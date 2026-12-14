"""Build self-contained, local friend cards and game-specific bundles."""

import datetime
import html
import io
import json
import os
import re
import secrets
import zipfile

import mods
import paths
from inventory import FORMAT, META, ROOT, Invalid, friend_card, label

# Leave space for the request wrapper and normalized fields on import.
MAX_RECEIPT_BYTES = 1_900_000


def folder():
    return paths.section("shares")


def save_file(title, ext, content):
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    for attempt in range(5):
        out = folder() / (title + "-" + stamp + "-" + secrets.token_hex(2) + "." + ext)
        try:
            fp = out.open("xb")
        except FileExistsError:
            continue
        try:
            with fp:
                fp.write(content)
            return {"file": out.name, "size": len(content)}
        except OSError:
            out.unlink(missing_ok=True)
            raise
    raise Invalid("文件名冲突，请再试一次。")


def allowed(games):
    return {g["id"]: g for g in games if "multi" in g["modes"]}


def card(games):
    if not 1 <= len(games) <= 2000:
        raise Invalid("每份填表可询问 1 到 2000 款游戏，请分开生成。")
    names = [dict(id=g["id"], name=label(g["name"]), english=label(g["english"])) for g in games]
    names.sort(key=lambda g: g["english"].lower())
    payload = json.dumps(
        {"games": names, "rules": META, "format": FORMAT}, ensure_ascii=False, separators=(",", ":")
    )
    payload = payload.replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026")
    template = (ROOT / "friend.template").read_text("utf8")
    page, count = re.subn(r"/\*INVENTORY\*/\s*null", lambda _: payload, template)
    if count != 1:
        raise Invalid("离线回执模板不可用，请检查游匣文件。")
    return page.encode("utf8")


def share_selection(raw, mine, mp):
    ids = raw.get("ids")
    if (
        not isinstance(ids, list)
        or not ids
        or len(ids) > 2000
        or any(not isinstance(i, str) or i not in mp for i in ids)
    ):
        raise Invalid("请先选择本机的多人游戏。")
    if len(ids) != len(set(ids)):
        raise Invalid("游戏清单存在重复项。")
    if any(i not in mine for i in ids):
        raise Invalid("游戏库已改变，请刷新后重试。")
    return [
        mine[i] if raw.get("includeMods") is True else dict(mine[i], mods=None, partial=False)
        for i in ids
    ]


def app_link(app):
    return "https://store.steampowered.com/app/" + app + "/"


def work_link(key):
    return "https://steamcommunity.com/sharedfiles/filedetails/?id=" + key[3:]


def suggestions(app):
    return [
        i
        for i in mods.CATALOG.values()
        if app in i["games"] and i["kind"] not in ("加载器", "依赖库")
    ]


def game_bundle(game, record, req):
    app = game["id"]
    spec = game["plan"]
    name = label(game["name"])
    mode = req.get("mode")
    if mode not in ("online", "remote", "local"):
        raise Invalid("请选择联机方式。")
    size = req.get("size")
    if type(size) != int or not 2 <= size <= 100:
        raise Invalid("人数应为 2 到 100。")
    if mode == "remote" and "remote" not in game["modes"]:
        raise Invalid("未检测到远程同乐标签。")
    if mode != "online" and "local" not in game["modes"] and mode != "remote":
        raise Invalid("未检测到本地合作标签。")
    selected = req.get("ws", [])
    mods = record.get("mods") or []
    avail = {i["key"] for i in mods if i["key"].startswith("ws:")}
    if not isinstance(selected, list) or any(
        not isinstance(i, str) or i not in avail for i in selected
    ):
        raise Invalid("工坊项目已变化，请刷新后重试。")
    include = req.get("includeMods") is True
    if req.get("kits"):
        raise Invalid("公开版不传递安装器。")
    links_only = suggestions(app) if req.get("resources") is True else []
    if mode != "online" and (links_only or selected):
        raise Invalid("同屏和远程同乐时，只需房主安装。")
    links = [(app_link(app), "打开 Steam 商店")]
    guide = []
    if mode == "remote":
        guide = [
            "只要房主安装并启动游戏。房主打开 Steam 好友列表，邀请大家远程同乐。",
            "来宾接受邀请，房主在 Steam 浮层分配控制器。若有卡顿，先降低串流画质。",
        ]
        links.append(("https://store.steampowered.com/remoteplay/", "Steam 远程同乐说明"))
    elif mode == "local":
        guide = ["大家使用同一台电脑。让房主启动游戏，接好控制器，再按游戏内提示加入。"]
    else:
        if spec.get("cost") == "pass":
            guide.append(
                "房主使用完整版。来宾可在游戏商店页查看并获取对应平台的好友通行证。先核对账号和平台要求。"
            )
        else:
            guide.append("打开 Steam 并确认有权运行这款游戏，安装并完成更新。")
            links.append(("steam://install/" + app, "交给 Steam 安装"))
        if record.get("build"):
            guide.append(
                "本次对照的房主游戏构建号为 "
                + record["build"]
                + "。版本不同先在 Steam 核对更新和测试分支。"
            )
        if record.get("update"):
            guide.append("房主的 Steam 显示有更新，更新完成后请重新核对版本。")
        if record.get("workshopUpdate") and selected:
            guide.append("房主的 Steam 工坊仍有待更新内容，请完成下载后再核对。")
        if selected:
            guide.append(
                "下方列出房主选中的工坊项目。通过各自的页面订阅，等 Steam 下载完毕再进游戏。"
            )
        if links_only:
            guide.append("下方是可选的模组原作者页面。按队伍实际需要选择，先核对前置依赖。")
        if spec.get("note"):
            guide.append(spec["note"])
        else:
            guide.append("由房主创建好友房或开启多人模式，其他人按游戏内提示加入。")
        links.append(("steam://rungameid/" + app, "在 Steam 启动"))
    guide.append("如需对比安装情况，打开同目录的「联机回执.html」，生成清单发回给房主。")
    if req.get("custom") is True:
        guide.append("房主自定义了组队人数。请确认对应模式、扩员模组和服务器设置。")
    esc = html.escape

    def action(url, title):
        return '<a rel="noreferrer noopener" href="' + esc(url) + '">' + esc(title) + " ↗</a>"

    title = (
        name
        + " · "
        + str(size)
        + " 人"
        + {"online": "在线组队", "local": "本地同屏", "remote": "远程同乐"}[mode]
    )
    page = [
        '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
        """<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">""",
        "<title>"
        + esc(title)
        + """</title><style>
        :root{color-scheme:light;--bg:#f1f3f8;--text:#171a24;--secondary:#656a78;--accent:#0966d6;--card:white;--line:#e2e6ed}
        @media(prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#111216;--text:#f7f8fc;--secondary:#afb4c3;--accent:#79b8ff;--card:#1d1e24;--line:#373942}}
        body{background:var(--bg);color:var(--text);font:16px/1.75 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei UI",sans-serif;margin:6vh auto;padding:0 5%;max-width:760px;overflow-wrap:anywhere}
        b,a{color:var(--accent)}h1{line-height:1.36;font-size:clamp(25px,5vw,36px);margin:12px 0 22px}
        h2{font-size:21px;margin:26px 0 6px}small{display:block;color:var(--secondary);margin:6px 0 12px}
        a,section,ol{background:var(--card);border:1px solid var(--line);border-radius:20px}
        a{display:inline-block;padding:7px 16px;text-decoration:none;margin:0 8px 8px 0;font-size:15px}
        a:hover,a:focus-visible{border-color:var(--accent)}li{padding:9px 0}li::marker{font-weight:650;color:var(--accent)}
        section,ol{padding:16px 22px;margin:18px 0}ol{padding-left:46px}
        </style><body><b>游匣　/　联机指南</b><h1>"""
        + esc(title)
        + "</h1>",
        "".join(action(*a) for a in links),
        "<ol>" + "".join("<li>" + esc(s) + "</li>" for s in guide) + "</ol>",
    ]
    if links_only:
        page.append(
            "<h2>模组推荐</h2><small>目录推荐，并非房主已装列表。链接由浏览器打开。</small>"
        )
        for item in links_only:
            page.append(action(item["source"], item["name"]))
    if selected:
        page.append("<h2>选中的工坊内容</h2>")
        for m in mods:
            if m["key"] in selected:
                page.append(action(work_link(m["key"]), m["name"]))
    if include and mode == "online":
        page.append(
            "<h2>房主的版本清单</h2><small>这是已识别文件的对照信息。模组是否启用、是否人人必装，要看实际玩法和说明。此清单不会复制文件。</small><section>"
        )
        entries = [i for i in mods if not i["key"].startswith("ws:") or i["key"] in selected]
        if record.get("partial"):
            page.append("<p>部分项目未读全。</p>")
        if not entries:
            page.append("未列出其他项目。")
        for m in entries:
            ident = m["hash"][:12]
            page.append(
                "<p>"
                + esc(m["name"])
                + "　"
                + esc(m["v"] or "")
                + " <small>"
                + esc(ident)
                + "</small></p>"
            )
        page.append("</section>")
    page.append(
        "<p><small>游戏由 Steam 提供。此包不含游戏本体、个人存档、账号或好友名单。安装前请核对来源与版本。</small></p></body></html>"
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as target:
        target.writestr("先看这里.html", "".join(page))
        target.writestr("联机回执.html", card([game]))
    safe = re.sub(r'[\\/:*?"<>|]+', "-", name).strip(" .")[:38]
    return save_file("游匣-" + safe + "-联机包", "zip", buf.getvalue())


def export(raw, games, mine):
    mp = allowed(games)
    act = raw["action"]
    if act == "folder":
        os.startfile(str(folder()))
        return {"ok": True}
    if act == "blank":
        chosen = raw.get("ids")
        if (
            not isinstance(chosen, list)
            or not chosen
            or any(not isinstance(i, str) or i not in mp for i in chosen)
        ):
            raise Invalid("请选择要询问好友的游戏。")
        return save_file("游匣-好友填一下", "html", card([mp[i] for i in dict.fromkeys(chosen)]))
    if act == "self":
        out = friend_card(
            dict(name=raw.get("name"), format=FORMAT, games=share_selection(raw, mine, mp))
        )
        data = json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode("utf8")
        if len(data) > MAX_RECEIPT_BYTES:
            raise Invalid("清单太大了，请取消附带模组信息，或减少游戏数量。")
        return save_file("游匣-我的联机清单", "json", data)
    if act == "pack":
        app = raw.get("id")
        if not isinstance(app, str) or app not in mp or app not in mine:
            raise Invalid("游戏库已更改，请刷新后重试。")
        return game_bundle(mp[app], mine[app], raw)
    raise Invalid("无法识别这项操作。")
