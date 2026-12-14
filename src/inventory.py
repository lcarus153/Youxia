"""只读本机的公开安装元数据。所有导出字段单独列白名单。"""

import hashlib
import json
import re
import stat
from pathlib import Path

import library
import mods

ROOT = Path(__file__).resolve().parent
META = {
    "workshop": {},
    "skip": ["smapi.consolecommands", "smapi.savebackup"],
    "versions": {
        m["pluginHash"]: m["version"] for m in mods.CATALOG.values() if m.get("pluginHash")
    },
}
MAX_ITEMS = 400
APP = r"[1-9][0-9]{0,9}"
DIGITS = r"[0-9]{1,20}"
ITEM = r'(?:ws:[1-9][0-9]{0,19}|loader:(?:bepinex|smapi|melonloader)|(?:bep|melon|pak|smapi):[^\\/:\x00-\x1f<>|"?*]{1,128})'
FORMAT = "youxia-party-1"


class Invalid(ValueError):
    """User-facing message. Never include user-provided values in these errors."""


def label(value, cap=128):
    return re.sub(
        r"[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ud800-\udfff]", "", str(value)
    ).strip()[:cap]


def integer(value):
    return str(value) if re.fullmatch(DIGITS, str(value)) and int(value) > 0 else ""


def manifest(text):
    # SMAPI allows comments and trailing commas. Preserve quoted strings including URLs.
    tok = r'"(?:[^"\\]|\\.)*"|//[^\r\n]*|/\*[\s\S]*?\*/'
    clean = re.sub(tok, lambda m: m[0] if m[0].startswith('"') else " ", text)
    clean = re.sub(r'"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])', lambda m: "" if m[0] == "," else m[0], clean)
    return json.loads(clean)


def good_name(name):
    return (
        isinstance(name, str)
        and name not in ("", ".", "..")
        and re.fullmatch(r'[^\\/:*?"<>|\x00-\x1f]{1,200}', name)
        and not name.endswith((".", " "))
    )


def check_item(raw):
    if not isinstance(raw, dict):
        raise Invalid("模组资料损坏，请重新生成清单。")
    k = raw.get("key")
    if not isinstance(k, str) or not re.fullmatch(ITEM, k) or label(k, 145) != k:
        raise Invalid("有无法识别的模组编号，请重新生成清单。")
    k = k.lower()
    n = raw.get("name", "")
    v = raw.get("v", "")
    h = raw.get("hash", "")
    if (
        not isinstance(n, str)
        or not isinstance(v, str)
        or not isinstance(h, str)
        or (h and not re.fullmatch(r"[0-9a-fA-F]{64}", h))
        or len(n) > 128
        or len(v) > 60
    ):
        raise Invalid("模组名称或版本格式有误。")
    if k.startswith("ws:"):
        if v and not re.fullmatch(DIGITS, v):
            raise Invalid("工坊版本格式有误。")
        n = META["workshop"].get(k[3:], "工坊 #" + k[3:])
    elif k.startswith("loader:"):
        n = {"bepinex": "BepInEx", "smapi": "SMAPI", "melonloader": "MelonLoader"}[k[7:]]
    v = META["versions"].get(h.lower(), label(v, 60))
    return dict(
        key=k,
        name=label(n) or k.split(":", 1)[1],
        v=v,
        hash=h.lower(),
        update=raw.get("update") is True,
    )


def friend_card(raw):
    if (
        not isinstance(raw, dict)
        or raw.get("format") != FORMAT
        or not isinstance(raw.get("games"), list)
    ):
        raise Invalid("需要游匣生成的好友清单，请选择 JSON 文件或粘贴联机码。")
    name = raw.get("name")
    if not isinstance(name, str) or not label(name) or len(name.strip()) > 24:
        raise Invalid("给好友起一个 1 到 24 字的昵称。")
    if not 1 <= len(raw["games"]) <= 2000:
        raise Invalid("清单需要包含 1 到 2000 款游戏。")
    seen = set()
    size = 0
    out = []
    for item in raw["games"]:
        if not isinstance(item, dict):
            raise Invalid("无法识别这份游戏清单。")
        app = item.get("id")
        status = item.get("state")
        if (
            not isinstance(app, str)
            or not re.fullmatch(APP, app)
            or app in seen
            or status not in ("owned", "installed")
        ):
            raise Invalid("清单包含重复编号或无效的游戏状态。")
        seen.add(app)
        record = dict(id=app, state=status)
        if status == "installed":
            build = item.get("build", "")
            if not isinstance(build, str) or (build and not integer(build)):
                raise Invalid("游戏构建号无效。")
            record.update(
                build=build,
                update=item.get("update") is True,
                mods=None,
                partial=False,
                workshopUpdate=False,
            )
            if item.get("mods") is not None:
                mods = item["mods"]
                if not isinstance(mods, list) or len(mods) > MAX_ITEMS:
                    raise Invalid("单款游戏的模组超出 400 条，请简化清单。")
                size += len(mods)
                if size > 5000:
                    raise Invalid("模组总数超过 5000 条，请分开生成。")
                items = [check_item(i) for i in mods]
                if len({i["key"] for i in items}) != len(items):
                    raise Invalid("清单含重复的模组编号。")
                record["mods"] = items
                record["partial"] = item.get("partial") is True
                record["workshopUpdate"] = item.get("workshopUpdate") is True or any(
                    i["update"] for i in items if i["key"].startswith("ws:")
                )
        out.append(record)
    return dict(format=FORMAT, name=label(name, 24), games=out)


class Reader:
    def __init__(self, base, app, folder):
        self.base = base
        self.app = app
        self.folder = folder
        self.items = {}
        self.partial = False
        self.workshop_update = False
        self.budget = 256 * 1024 * 1024
        self.visited = 0

    def safe(self, path):
        # Every component below the selected Steam library must be a real file or directory.
        try:
            rel = path.relative_to(self.base)
            p = self.base
            for name in rel.parts:
                if not good_name(name):
                    raise ValueError
                p = p / name
                if getattr(p.lstat(), "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                    raise ValueError
            return True
        except FileNotFoundError:
            return False
        except (OSError, ValueError):
            self.partial = True
            return False

    def put(self, key, name, v="", file=None, update=False):
        key = key.lower()
        if len(self.items) >= MAX_ITEMS or key in self.items:
            self.partial = True
            return
        h = ""
        if file:
            try:
                if (
                    self.safe(file)
                    and file.is_file()
                    and 0 < file.stat().st_size <= min(self.budget, 32 * 1024 * 1024)
                ):
                    self.budget -= file.stat().st_size
                    digest = hashlib.sha256()
                    with file.open("rb") as f:
                        for chunk in iter(lambda: f.read(262144), b""):
                            digest.update(chunk)
                    h = digest.hexdigest()
                else:
                    self.partial = True
            except OSError:
                self.partial = True
        try:
            self.items[key] = check_item(
                dict(key=key, name=label(name), v=label(v, 60), hash=h, update=update)
            )
        except Invalid:
            self.partial = True

    def walk(self, folder, suffix, level=0):
        if not self.safe(folder) or not folder.is_dir():
            return
        if level > 7 or self.visited >= 6500:
            self.partial = True
            return
        try:
            entries = []
            for f in folder.iterdir():
                self.visited += 1
                if self.visited > 6500:
                    self.partial = True
                    break
                if f.name.startswith(".") or f.name.lower() in (
                    "__macosx",
                    "disabled",
                    "backup",
                    "backups",
                ):
                    continue
                if not self.safe(f):
                    continue
                if f.is_file() and f.name.lower().endswith(suffix):
                    if suffix != "manifest.json" or f.name.lower() == suffix:
                        yield f
                        if suffix == "manifest.json":
                            return
                elif f.is_dir():
                    entries.append(f)
            for sub in entries:
                yield from self.walk(sub, suffix, level + 1)
        except OSError:
            self.partial = True

    def add_loader(self, key, *paths):
        for n in paths:
            entry = self.folder / n
            if self.safe(entry) and entry.is_file():
                self.put("loader:" + key, key, file=entry)
                return True
        return False

    def workshop(self):
        wd = self.base / "workshop"
        acf = wd / ("appworkshop_" + self.app + ".acf")
        if not self.safe(acf):
            if self.safe(wd / "content" / self.app):
                self.partial = True
            return
        if acf.stat().st_size > 8 * 1024 * 1024:
            self.partial = True
            return
        info = library.parse_vdf(acf)["appworkshop"]
        if info["appid"] != self.app:
            self.partial = True
            return
        self.workshop_update = bool(
            library.number(info.get("needsupdate")) or library.number(info.get("needsdownload"))
        )
        for key, row in info.get("workshopitemsinstalled", {}).items():
            if len(self.items) >= MAX_ITEMS:
                self.partial = True
                break
            if not integer(key):
                continue
            path = wd / "content" / self.app / key
            if not self.safe(path) or not path.is_dir() or not any(path.iterdir()):
                self.partial = True
                continue
            recent = info.get("workshopitemdetails", {}).get(key, {})
            v = integer(row.get("manifest")) or integer(row.get("ugchandle"))
            newer = integer(recent.get("latest_manifest"))
            if newer and v and newer != v:
                self.workshop_update = True
            self.put("ws:" + key, "", v, update=bool(newer and v and newer != v))

    def mods(self):
        top = self.folder
        if not self.safe(top):
            self.partial = True
            return
        if self.app == "413150":
            loader = self.add_loader("smapi", "StardewModdingAPI.dll")
            for path in self.walk(top / "Mods", "manifest.json"):
                try:
                    if path.stat().st_size > 256 * 1024:
                        raise ValueError
                    item = {
                        str(a).lower(): b for a, b in manifest(path.read_text("utf-8-sig")).items()
                    }
                    k = item["uniqueid"].strip().lower()
                    if k in META["skip"] or k.startswith("codex."):
                        continue
                    dll = item.get("entrydll")
                    if dll and not good_name(dll):
                        self.partial = True
                        dll = None
                    if not loader:
                        self.partial = True
                    self.put(
                        "smapi:" + k,
                        item.get("name") or k,
                        item.get("version", ""),
                        path.parent / dll if dll else None,
                    )
                except (OSError, ValueError, TypeError, KeyError, AttributeError):
                    self.partial = True
        bep = self.add_loader(
            "bepinex", "BepInEx/core/BepInEx.dll", "BepInEx/core/BepInEx.Core.dll"
        )
        for subdir in ("plugins", "patchers"):
            for f in self.walk(top / "BepInEx" / subdir, ".dll"):
                if not bep:
                    self.partial = True
                self.put("bep:" + f.name, f.stem, file=f)
        if self.add_loader(
            "melonloader",
            "MelonLoader/net6/MelonLoader.dll",
            "MelonLoader/net35/MelonLoader.dll",
            "MelonLoader/MelonLoader.dll",
        ):
            for root in ("Mods", "Plugins"):
                for f in self.walk(top / root, ".dll"):
                    self.put("melon:" + f.name, f.stem, file=f)
        for folder in list_dirs(top):
            if not self.safe(folder):
                continue
            for sub in ("~mods", "LogicMods"):
                for f in self.walk(folder / "Content" / "Paks" / sub, ".pak"):
                    self.put("pak:" + f.name, f.stem, file=f)

    def read(self, item):
        for inspect in (self.mods, self.workshop):
            try:
                inspect()
            except (AttributeError, KeyError, OSError, ValueError, TypeError, StopIteration):
                self.partial = True
        return dict(
            id=self.app,
            state="installed",
            build=integer(item.get("buildid")),
            update=bool(library.number(item.get("stateflags")) & 2),
            mods=sorted(
                self.items.values(), key=lambda m: (not m["key"].startswith("loader:"), m["key"])
            ),
            partial=self.partial,
            workshopUpdate=self.workshop_update,
        )


def list_dirs(parent):
    for index, child in enumerate(parent.iterdir()):
        if index > 512:
            raise ValueError("目录过多")
        if child.is_dir() and not child.name.startswith("."):
            yield child


def scan(games, steam=None):
    records = library.manifests(steam or library.find_steam())
    results = {}
    for g in games:
        app = g["id"]
        if "multi" not in g["modes"] or app not in records:
            continue
        item = records[app]
        base = item["_base"]
        results[app] = Reader(base, app, base / "common" / item["installdir"]).read(item)
    return results
