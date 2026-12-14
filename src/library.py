"""Read Steam's local data. Only installed apps and aggregate play records leave this module."""

import hashlib
import json
import os
import re
import struct
import time
import winreg
from pathlib import Path


def number(value, default=0):
    try:
        return int(value)
    except (ValueError, TypeError, OverflowError):
        return default


def reg(hive, path, name):
    try:
        with winreg.OpenKey(hive, path) as k:
            return winreg.QueryValueEx(k, name)[0]
    except OSError:
        return None


def find_steam():
    candidates = [
        reg(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam", "SteamPath"),
        reg(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Valve\Steam", "InstallPath"),
        os.path.expandvars(r"%ProgramFiles(x86)%\Steam"),
    ]
    for path in candidates:
        if path and (Path(path) / "steamapps").is_dir():
            return Path(path)
    raise RuntimeError("找不到 Steam 安装位置，请先启动 Steam 再刷新。")


_TOKENS = re.compile(r'"((?:[^"\\]|\\.)*)"|([{}])|//[^\r\n]*')

CATALOG = json.loads(Path(__file__).with_name("catalog.json").read_text("utf8"))
GENRES = {
    1: "动作",
    2: "策略",
    3: "角色扮演",
    4: "休闲",
    9: "竞速",
    18: "体育",
    23: "独立",
    25: "冒险",
    28: "模拟",
}


def parse_vdf(path):
    if path.stat().st_size > 64 * 1024 * 1024:
        raise ValueError("Steam 文件过大")
    text = path.read_text("utf-8-sig", errors="replace")
    tokens = (
        m[2] or re.sub(r'\\(["\\])', r"\1", m[1])
        for m in _TOKENS.finditer(text)
        if m[1] != None or m[2]
    )

    def read(depth):
        if depth > 48:
            raise ValueError("VDF 嵌套过深")
        d = {}
        for key in tokens:
            if key == "}":
                break
            val = next(tokens, "")
            d[key.lower()] = read(depth + 1) if val == "{" else val
        return d

    return read(0)


def binary_common(data, start, limit, keys):
    """Common fields of a bounded binary AppInfo KeyValues record (Steam version 0x29)."""
    pos = start

    def take(n):
        nonlocal pos
        at = pos
        if at + n > limit:
            raise ValueError
        pos += n
        return data[at:pos]

    def read(depth):
        nonlocal pos
        if depth > 40:
            raise ValueError
        out = {}
        while pos < limit:
            typ = take(1)[0]
            if typ in (8, 11):
                break
            key = keys[int.from_bytes(take(4), "little")]
            if typ == 0:
                value = read(depth + 1)
            elif typ == 1:
                end = data.index(b"\0", pos, limit)
                value = data[pos:end].decode("utf8", "replace")
                pos = end + 1
            elif typ in (2, 3, 4, 6, 7, 10):
                value = int.from_bytes(take(8 if typ in (7, 10) else 4), "little")
            else:
                raise ValueError
            out[key] = value
            if depth == 1 and key == "common":
                return out
            if depth == 0 and key == "appinfo":
                return out
        return out

    return read(0).get("appinfo", {}).get("common", {})


def appinfo(path, ids):
    if path.stat().st_size > 768 * 1024 * 1024:
        return {}
    data = path.read_bytes()
    version, _, offset = struct.unpack_from("<IIQ", data)
    if version != 0x07564429 or offset + 4 > len(data):
        return {}
    keys = data[offset + 4 :].decode("utf8", "replace").split("\0")
    result = {}
    pos = 16
    while pos + 8 < offset:
        app, size = struct.unpack_from("<II", data, pos)
        after = pos + 8 + size
        if not app or size < 60 or after > offset:
            break
        if str(app) in ids:
            try:
                result[str(app)] = binary_common(data, pos + 68, after, keys)
            except (ValueError, IndexError, KeyError, AttributeError, struct.error):
                pass
        pos = after
    return result


def profile_data(steam, system=True):
    # Never combine user profiles. Do not read login data or emit account identifiers.
    no_account = ({}, "未读取个人时长", "guest")
    if not system:
        identity = os.path.normcase(str(steam.absolute()))
        return (
            {},
            "手动选择的游戏库 · 未读取个人时长",
            "custom-" + hashlib.sha256(identity.encode()).hexdigest()[:16],
        )
    active = number(
        reg(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam\ActiveProcess", "ActiveUser")
    )
    if not 0 < active <= 0xFFFFFFFF:
        return no_account
    profile = steam / "userdata" / str(active) / "config/localconfig.vdf"
    method = "当前 Steam 账号"
    key = hashlib.sha256(("play-shelf|" + profile.parents[1].name).encode()).hexdigest()[:16]
    try:
        config = parse_vdf(profile)
        for k in ["userlocalconfigstore", "software", "valve", "steam", "apps"]:
            config = config.get(k, {})
        if isinstance(config, dict) and config:
            return config, method, key
    except (OSError, AttributeError, ValueError):
        pass
    return {}, "本机没有可用的时长记录", key


def manifests(steam):
    bases = [steam / "steamapps"]
    try:
        for item in parse_vdf(bases[0] / "libraryfolders.vdf")["libraryfolders"].values():
            path = item.get("path", "") if isinstance(item, dict) else item
            if (
                isinstance(path, str)
                and re.match(r"^[A-Za-z]:[\\/]", path)
                and ".." not in Path(path).parts
            ):
                base = Path(path) / "steamapps"
                if base not in bases:
                    bases.append(base)
    except (ValueError, KeyError, AttributeError, OSError):
        pass
    result = {}
    for base in bases:
        for path in base.glob("appmanifest_*.acf"):
            try:
                item = parse_vdf(path)["appstate"]
                id = item["appid"]
                if (
                    not re.fullmatch(r"[1-9][0-9]{0,9}", id)
                    or path.stem.lower() != "appmanifest_" + id
                    or not number(item.get("stateflags")) & 4
                ):
                    continue
                sub = item.get("installdir", "")
                if not isinstance(item.get("name"), str) or not item["name"].strip():
                    continue
                if (
                    sub in ("", ".", "..")
                    or not isinstance(sub, str)
                    or sub != Path(sub).name
                    or not (base / "common" / sub).is_dir()
                ):
                    continue
                item["_base"] = base
                result[id] = item
            except (AttributeError, KeyError, ValueError, TypeError, OSError):
                continue
    return result


def artwork(steam, id):
    folder = steam / "appcache/librarycache" / id
    art = {}
    for path in folder.glob("**/*"):
        if not path.is_file() or path.suffix.lower() not in (".webp", ".jpg", ".jpeg", ".png"):
            continue
        name = path.stem.lower()
        if name.startswith(("library_600x900", "library_capsule")):
            kind = "cover"
        elif name.startswith(("library_header", "header")):
            kind = "banner"
        elif name.startswith("library_hero") and "blur" not in name:
            kind = "hero"
        else:
            continue
        rank = ("schinese" in name, name.startswith("library_"), path.stat().st_mtime)
        if kind not in art or rank > art[kind][0]:
            art[kind] = (rank, path)
    return {k: p[1] for k, p in art.items()}


def local_title(id, common, item):
    localized = common.get("name_localized", {})
    text = localized.get("schinese") if isinstance(localized, dict) else None
    return (
        (text if isinstance(text, str) else None)
        or reg(
            winreg.HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Steam App " + id,
            "DisplayName",
        )
        or item["name"]
    )


def scan(steam=None, system=True):
    steam = steam or find_steam()
    records = manifests(steam)
    if not records:
        raise RuntimeError("尚未读到已安装的游戏。等 Steam 库加载完成后再刷新。")
    try:
        info = appinfo(steam / "appcache/appinfo.vdf", records)
    except (OSError, ValueError, IndexError, struct.error):
        info = {}
    apps, method, uid = profile_data(steam, system)
    games = []
    art = {}
    excluded = 0
    features = {
        "solo": {2},
        "multi": {1, 9, 24, 36, 37, 38, 39, 49},
        "coop": {9, 38, 39},
        "online": {36, 38},
        "local": {24, 37, 39},
        "remote": {44},
        "workshop": {30},
        "versus": {36, 37, 49},
    }
    for id, m in records.items():
        c = info.get(id, {})
        if not isinstance(c, dict):
            c = {}
        for field in ("category", "genres"):
            if not isinstance(c.get(field), dict):
                c[field] = {}
        if id in {"228980", "223850", "431960", "629520", "993090"} or str(
            c.get("type", "game")
        ).lower() not in ("game", "demo", "beta", "playtest"):
            excluded += 1
            continue
        profile = apps.get(id, {})
        if not isinstance(profile, dict):
            profile = {}
        cats = {number(k.split("_")[-1]) for k, v in c.get("category", {}).items() if number(v)}
        modes = [tag for tag, ids in features.items() if ids & cats]
        spec = CATALOG.get(id, {})
        for tag in ("multi", "online", "local", "versus", "coop"):
            if (bool(spec) if tag == "multi" else spec.get(tag)) and tag not in modes:
                modes.append(tag)
        raw = {
            k: max(0, min(9999999999, number(profile.get(k))))
            for k in ["lastplayed", "playtime", "playtime2wks"]
        }
        try:
            pics = artwork(steam, id)
        except OSError:
            pics = {}
        for kind, path in list(pics.items()):
            try:
                if (
                    not path.resolve().is_relative_to((steam / "appcache/librarycache").resolve())
                    or path.stat().st_size > 20 * 1024 * 1024
                ):
                    pics.pop(kind)
                    continue
                art[f"{id}/{kind}"] = path
            except OSError:
                pics.pop(kind)
        genres = [GENRES[number(v)] for v in c.get("genres", {}).values() if number(v) in GENRES]
        games.append(
            dict(
                id=id,
                name=spec.get("title") or (local_title(id, c, m) if system else m["name"]),
                english=m["name"],
                size=number(m.get("sizeondisk")),
                groups=spec.get("online"),
                groupNote=spec.get("note"),
                plan=spec,
                genres=genres,
                minutes=raw["playtime"],
                recent=raw["playtime2wks"],
                last=raw["lastplayed"],
                modes=modes,
                update=bool(number(m["stateflags"]) & 2),
                pictures=list(pics),
            )
        )
    if not games:
        raise RuntimeError("库里没有可显示的已安装游戏。")
    games.sort(key=lambda x: (x["last"], x["minutes"]), reverse=True)
    return (
        dict(
            games=games,
            demo=False,
            profile=method,
            excluded=excluded,
            categories=len(info),
            scanned=int(time.time()),
        ),
        art,
        uid,
    )
