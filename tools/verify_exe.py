"""Offline launch and integration test of the shipped Windows executable."""

import argparse
import http.client
import json
import os
import queue
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
import demo
import library
import mods
import paths


def verify(executable):
    with tempfile.TemporaryDirectory(prefix="Youxia 汉字 & spaces ") as temp:
        home = Path(temp)
        binary = home / "游匣 test.exe"
        shutil.copyfile(executable, binary)
        system = Path(os.environ["SystemRoot"])
        env = dict(
            os.environ,
            LOCALAPPDATA=str(home),
            APPDATA=str(home),
            TEMP=str(home),
            TMP=str(home),
            PYTHONHOME=str(home / "no-python"),
            PYTHONPATH=str(home / "no-site-packages"),
            PATH=os.pathsep.join([str(system / "System32"), str(system)]),
        )
        empty = home / "空游戏库"
        empty.mkdir()

        def check(*args):
            result = subprocess.run(
                [str(binary), "--check", *args],
                cwd=home,
                env=env,
                timeout=45,
                capture_output=True,
                check=True,
            )
            data = json.loads(result.stdout)
            assert data["https"] and data["version"] == paths.VERSION
            assert data["mods"] == len(mods.CATALOG) and data["catalog"] == len(library.CATALOG)
            return data

        example = check("--demo")
        assert example["demo"] and example["games"] == len(demo.SAMPLES)
        assert check("--steam", str(empty))["games"] == 0
        steam = home / "测试 库/steamapps"
        (steam / "common/Demo").mkdir(parents=True)
        (steam / "appmanifest_3527290.acf").write_text(
            '"AppState" {"appid" "3527290" "StateFlags" "4" "name" "Demo" "installdir" "Demo"}',
            "utf8",
        )
        assert check("--steam", str(steam))["games"] == 1
        proc = subprocess.Popen(
            [str(binary), "--serve-only", "--demo", "--steam", str(empty)],
            cwd=home,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        try:
            result = queue.Queue()
            threading.Thread(target=lambda: result.put(proc.stdout.readline()), daemon=True).start()
            url = urlsplit(result.get(timeout=45).decode().strip())
            assert url.scheme == "http" and url.hostname == "127.0.0.1" and url.port

            def request(path, payload=None):
                conn = http.client.HTTPConnection("127.0.0.1", url.port, timeout=10)
                try:
                    headers = {"Origin": "http://" + url.netloc, "Content-Type": "application/json"}
                    conn.request(
                        "GET" if payload is None else "POST",
                        url.path + path,
                        json.dumps(payload) if payload is not None else None,
                        headers,
                    )
                    res = conn.getresponse()
                    assert res.status == 200, (path, res.status)
                    return res.read()
                finally:
                    conn.close()

            for filename in (
                "",
                "shelf.js",
                "team.js",
                "mods.js",
                "style.css",
                "motion.js",
                "mark.svg",
                "alpine.png",
                "postcards.png",
                "team.css",
                "mods.css",
                "game.ico",
            ):
                shipped = request(filename)
                assert shipped
                if filename in ("mark.svg", "alpine.png", "postcards.png", "motion.js", "game.ico"):
                    expected = ROOT / "src" / filename
                    assert shipped == expected.read_bytes(), filename
            data = json.loads(request("data"))
            assert data["demo"] and len(data["games"]) == example["games"]
            assert request("art/" + data["games"][0]["id"] + "/hero").startswith(b"<svg")
            assert (
                len(json.loads(request("mods", {"action": "list"}))["catalog"]) == example["mods"]
            )
            team = {"rev": data["rev"], "action": "view"}
            assert len(json.loads(request("team", team))["catalog"]) == example["catalog"]
            form = json.loads(request("team", dict(team, action="blank", ids=["3527290"])))
            html = (home / "Youxia/shares" / form["file"]).read_text("utf8")
            assert "3527290" in html and "/*INVENTORY*/" not in html
            request(
                "prefs", {"rev": data["rev"], "action": "stars", "id": "3527290", "value": True}
            )
            for kind, setting in (("theme", "dark"), ("view", "list")):
                request("prefs", {"rev": data["rev"], "action": kind, "value": setting})
            request("refresh", {})
            saved = json.loads(request("data"))["prefs"]
            assert saved["theme"] == "dark" and saved["view"] == "list"
            assert json.loads(request("data"))["prefs"]["stars"] == ["3527290"]
            request("mode", {"value": "steam"})
            assert json.loads(request("data"))["games"] == []
            request("close", {})
            assert proc.wait(timeout=25) == 0
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=10)
            proc.stdout.close()
            proc.stderr.close()
    print(f"Youxia {paths.VERSION}: packaged Windows smoke test passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("exe", type=Path, nargs="?", default=ROOT / "dist/Youxia.exe")
    args = parser.parse_args()
    verify(args.exe.resolve(strict=True))
