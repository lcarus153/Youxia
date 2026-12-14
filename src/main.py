import sys

sys.dont_write_bytecode = True
import argparse
import ctypes
import json
import os
import secrets
import subprocess
import tempfile
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import demo
import inventory
import library
import mods
import party
import paths

ROOT = Path(__file__).resolve().parent
MIME = {
    ".png": "image/png",
    ".webp": "image/webp",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".ico": "image/x-icon",
    ".svg": "image/svg+xml",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".html": "text/html; charset=utf-8",
}
FILES = {
    "": "index.html",
    "game.ico": "game.ico",
    "mark.svg": "mark.svg",
    "alpine.png": "alpine.png",
    "postcards.png": "postcards.png",
    "style.css": "style.css",
    "motion.js": "motion.js",
    "shelf.js": "shelf.js",
    "team.js": "team.js",
    "team.css": "team.css",
    "mods.js": "mods.js",
    "mods.css": "mods.css",
}
VISUAL_OPTIONS = {
    "theme": ("auto", "light", "dark"),
    "view": ("grid", "list"),
}


def preferences(path, *, editing=False):
    try:
        if path.is_file():
            raw = json.loads(path.read_text("utf-8"))
            if isinstance(raw, dict):
                clean = {}
                for key in ("stars", "ignore"):
                    if isinstance(raw.get(key), list):
                        clean[key] = [
                            i
                            for i in raw[key]
                            if isinstance(i, str) and i.isascii() and i.isdigit() and len(i) <= 10
                        ]
                if valid_picker(raw.get("picker")):
                    p = raw["picker"]
                    clean["picker"] = {"party": p["party"], "style": p["style"]}
                for key, allowed in VISUAL_OPTIONS.items():
                    if raw.get(key) in allowed:
                        clean[key] = raw[key]
                return clean
            raise ValueError("Expected a profile object")
    except (OSError, ValueError, RecursionError) as error:
        if editing:
            raise party.Invalid("无法读取原偏好，已保留原文件。请检查偏好档案后再试。") from error
    return {}


def valid_picker(p):
    return (
        isinstance(p, dict)
        and p.get("party")
        in (
            "all",
            "1",
            "2",
            "3",
            "4",
            "5",
            "6",
            "7",
            "8",
            "9",
            "10",
            "11",
            "12",
            "multi",
            "online",
            "local",
        )
        and p.get("style") in ("all", "coop", "casual", "fresh", "stars", "versus")
    )


def store(path, data):
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(
            "w", encoding="utf-8", dir=path.parent, suffix=".tmp", delete=False
        ) as f:
            tmp = Path(f.name)
            json.dump(data, f, ensure_ascii=False)
        os.replace(tmp, path)
    finally:
        if tmp and tmp.exists():
            tmp.unlink(missing_ok=True)


class State:
    def __init__(self, example=False, steam=None):
        self.lock = threading.RLock()
        self.route = "/" + secrets.token_hex(24) + "/"
        self.deadline = time.monotonic() + 90
        self.custom = steam
        self.example = example
        self.downloads = mods.Downloads()
        self.reload()

    def reload(self, example=None):
        with self.lock:
            if example is not None:
                self.example = example
            self.steam = None
            try:
                if self.example:
                    result = demo.library_data()
                else:
                    self.steam = self.custom or library.find_steam()
                    result = library.scan(self.steam, system=self.custom is None)
            except (
                OSError,
                RuntimeError,
                ValueError,
                AttributeError,
                KeyError,
                TypeError,
                RecursionError,
            ):
                result = (
                    dict(
                        games=[],
                        profile="尚未连接游戏库",
                        demo=False,
                        categories=0,
                        excluded=0,
                        scanned=int(time.time()),
                    ),
                    {},
                    "guest",
                )
            self.data, self.art, uid = result
            self.profile = uid
            self.data.update(
                version=paths.VERSION,
                modGames=sorted({i for m in mods.CATALOG.values() for i in m["games"]}),
                custom=self.custom is not None,
            )
            home = paths.section("demo" if self.example else "profiles")
            self.path = home / ("prefs-" + uid + ".json")
            self.party_file = home / ("party-" + uid + ".json")
            self.inventory = None
            self.prefs = preferences(self.path)
            self.ids = {g["id"] for g in self.data["games"]}
            self.rev = secrets.token_hex(8)

    def scan_inventory(self):
        if self.example:
            return {
                g["id"]: dict(
                    id=g["id"],
                    state="installed",
                    build="",
                    update=False,
                    mods=[],
                    partial=False,
                    workshopUpdate=False,
                )
                for g in self.data["games"]
            }
        return inventory.scan(self.data["games"], self.steam) if self.steam else {}

    def save(self, raw):
        with self.lock, paths.profile_lock(self.path):
            if self.rev != raw.get("rev"):
                raise ValueError("数据已刷新，请重试")
            # Operate only on the requested preference, preserving changes made by other windows.
            prefs = preferences(self.path, editing=True)
            action = raw["action"]
            if action in ("stars", "ignore"):
                item = str(raw["id"])
                if item not in self.ids:
                    raise ValueError
                items = set(prefs.get(action, []))
                if raw["value"] is True:
                    items.add(item)
                else:
                    items.discard(item)
                prefs[action] = sorted(items)
            elif action == "picker":
                p = raw["value"]
                if not valid_picker(p):
                    raise ValueError
                prefs[action] = {"party": p["party"], "style": p["style"]}
            elif action in VISUAL_OPTIONS and raw.get("value") in VISUAL_OPTIONS[action]:
                prefs[action] = raw["value"]
            else:
                raise ValueError
            store(self.path, prefs)
            self.prefs = prefs
            return prefs


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(6)

    def send(self, content, typ, status=200, asset=False):
        self.send_response(status)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(content)))
        self.send_header(
            "Cache-Control",
            "private, max-age=1800" if asset and self.server.state.example else "no-store",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        )
        self.end_headers()
        self.wfile.write(content)

    def respond(self, obj, status=200):
        self.send(
            json.dumps(obj, ensure_ascii=False).encode("utf-8"),
            "application/json; charset=utf-8",
            status,
        )

    def route(self, post=False):
        state = self.server.state
        host = "127.0.0.1:" + str(self.server.server_port)
        if self.headers.get("Host") != host or not self.path.startswith(state.route):
            return None
        if post and self.headers.get("Origin") != "http://" + host:
            return None
        if self.headers.get("Sec-Fetch-Site") not in (None, "none", "same-origin"):
            return None
        state.deadline = time.monotonic() + 310
        return self.path[len(state.route) :].split("?", 1)[0]

    def do_GET(self):
        path = self.route()
        state = self.server.state
        try:
            if path in FILES:
                file = ROOT / FILES[path]
            elif path and path.startswith("art/"):
                with state.lock:
                    file = state.art[path[4:]]
                    if state.example:
                        return self.send(demo.illustration(*file), "image/svg+xml", asset=True)
            elif path == "data":
                with state.lock:
                    return self.respond(dict(**state.data, prefs=state.prefs, rev=state.rev))
            elif path == "ping":
                return self.respond(True)
            else:
                return self.respond(False, 404)
            asset = path.startswith("art/") or path in ("alpine.png", "postcards.png", "mark.svg")
            self.send(file.read_bytes(), MIME[file.suffix.lower()], asset=asset)
        except (ConnectionError, TimeoutError):
            pass
        except (KeyError, OSError):
            self.respond(False, 404)

    def do_POST(self):
        path = self.route(True)
        state = self.server.state
        try:
            length = int(self.headers.get("Content-Length", 0))
            if length < 0 or length > (2097152 if path == "team" else 2048) or not path:
                return self.respond(False, 403)
            payload = self.rfile.read(length)
            if path == "close":
                state.deadline = time.monotonic() + 7
                return self.respond(True)
            if path == "mods":
                raw = json.loads(payload)
                if not isinstance(raw, dict):
                    raise ValueError
                if raw.get("action") == "installed":
                    with state.lock:
                        if state.inventory is None:
                            state.inventory = state.scan_inventory()
                        found = {
                            i: [
                                dict(key=m["key"], hash=m.get("hash", ""), v=m.get("v", ""))
                                for m in x["mods"]
                                if not m["key"].startswith("ws:")
                            ]
                            for i, x in state.inventory.items()
                        }
                    return self.respond(found)
                answer = state.downloads.handle(raw)
                if raw.get("action") == "list":
                    answer["names"] = {
                        app: library.CATALOG[app]["title"] for app in state.data["modGames"]
                    }
                return self.respond(answer)
            if path == "mode":
                raw = json.loads(payload)
                if raw.get("value") not in ("demo", "steam"):
                    raise ValueError
                state.reload(example=raw["value"] == "demo")
                return self.respond(True)
            if path == "refresh":
                state.reload()
                return self.respond(True)
            if path == "prefs":
                return self.respond(state.save(json.loads(payload)))
            if path == "team":
                return self.respond(party.handle(state, json.loads(payload), store))
            return self.respond(False, 404)
        except (party.Invalid, mods.DownloadError, paths.ProfileBusy) as e:
            return self.respond({"error": str(e)}, 400)
        except (ValueError, TypeError, KeyError, RecursionError, AttributeError, OverflowError):
            return self.respond({"error": "数据格式无效，请检查输入或刷新后再试。"}, 400)
        except (ConnectionError, TimeoutError):
            return
        except (OSError, RuntimeError):
            return self.respond({"error": "读写失败，请检查目录权限并确认 Steam 库可用。"}, 500)


def open_window(url):
    # Let the browser use system DLLs, independent of the bundled Python runtime.
    if getattr(sys, "frozen", False) and os.name == "nt":
        ctypes.windll.kernel32.SetDllDirectoryW(None)

    for loc in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
        edge = Path(os.environ.get(loc, "")) / "Microsoft/Edge/Application/msedge.exe"
        if edge.is_file():
            try:
                subprocess.Popen(
                    [
                        str(edge),
                        "--app=" + url,
                        "--window-size=1380,920",
                        "--no-first-run",
                        "--no-default-browser-check",
                    ]
                )
                return
            except OSError:
                pass
    if os.name == "nt":
        os.startfile(url)
        return
    if not webbrowser.open(url):
        raise RuntimeError("无法打开浏览器，请检查系统默认浏览器。")


def report(line):
    if sys.stdout is not None:
        print(line, flush=True)
    elif os.name == "nt":
        # A windowed build only has stdout when a test harness supplies a pipe.
        api = ctypes.windll.kernel32
        api.GetStdHandle.restype = ctypes.c_void_p
        pipe = ctypes.c_void_p(api.GetStdHandle(-11))
        if pipe.value and api.GetFileType(pipe) == 3:
            buf = (line + "\n").encode("utf8")
            api.WriteFile(pipe, buf, len(buf), ctypes.byref(ctypes.c_ulong()), None)


def main():
    parser = argparse.ArgumentParser(description="Youxia desktop library")
    parser.add_argument("--serve-only", action="store_true")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--demo", action="store_true")
    parser.add_argument(
        "--steam", type=Path, help="Steam root or SteamLibrary, without personal history"
    )
    args = parser.parse_args()
    custom = args.steam
    if custom is not None:
        if not custom.is_absolute() or custom.drive.startswith("\\\\") or ".." in custom.parts:
            raise ValueError("请提供本机 Steam 根目录的完整路径。")
        if custom.name.lower() == "steamapps":
            custom = custom.parent
    state = State(example=args.demo, steam=custom)
    if args.check:
        mods.download_client(mods.SITES["github.com"])
        report(
            json.dumps(
                dict(
                    games=len(state.ids),
                    assets=len(state.art),
                    demo=state.example,
                    catalog=len(library.CATALOG),
                    mods=len(mods.CATALOG),
                    https=True,
                    version=paths.VERSION,
                )
            )
        )
        return
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        server.daemon_threads = True
        server.timeout = 1
        server.state = state
        url = "http://127.0.0.1:" + str(server.server_port) + state.route
        if args.serve_only:
            report(url)
        else:
            open_window(url)
        try:
            while time.monotonic() < state.deadline or state.downloads.busy():
                server.handle_request()
        finally:
            state.downloads.close()


if __name__ == "__main__":
    try:
        main()
    except Exception:
        if sys.stderr:
            raise
        if "--check" in sys.argv or "--serve-only" in sys.argv:
            report('{"error":"startup failed"}')
            raise SystemExit(1)
        ctypes.windll.user32.MessageBoxW(
            None,
            "无法启动游匣。请检查用户目录权限和系统浏览器，也可以从终端运行源码查看详情。",
            "游匣",
            0x10,
        )
        raise SystemExit(1)
