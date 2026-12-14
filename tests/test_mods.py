"""Exercise the same downloader as the UI, without contacting external services."""

import hashlib
import json
import re
import sys
import tempfile
import threading
import unittest
import zipfile
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
import inventory
import library
import mods
import paths


def package(name="docs/readme.txt"):
    obj = BytesIO()
    with zipfile.ZipFile(obj, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(name, b"local test fixture")
    return obj.getvalue()


def sample(raw):
    return dict(
        id="Example-Project",
        version="1.0.0",
        size=len(raw),
        sha256=hashlib.sha256(raw).hexdigest(),
        download="https://thunderstore.io/package/download/Example/Project/1.0.0/",
    )


def response(raw, length=None):
    buf = BytesIO(raw)
    buf.headers = {} if length is None else {"Content-Length": str(length)}
    return buf


class CatalogTests(unittest.TestCase):
    def test_all_games_and_dependencies(self):
        for app, game in library.CATALOG.items():
            self.assertRegex(app, r"^[1-9]\d*$")
            self.assertTrue(game["title"] and game["note"])
            for k in ("url", "modUrl"):
                if k in game:
                    self.assertEqual(urlsplit(game[k]).scheme, "https")
        for key, row in mods.CATALOG.items():
            with self.subTest(key=key):
                self.assertTrue(
                    row["name"].strip() and row["author"].strip() and row["description"].strip()
                )
                self.assertTrue(set(row["games"]) <= library.CATALOG.keys())
                if "match" in row:
                    inventory.check_item({"key": row["match"], "hash": row.get("pluginHash", "")})
                if "download" not in row:
                    self.assertNotIn("sha256", row)
                    self.assertNotIn("size", row)
                for dep in row["requires"]:
                    k = re.sub(r"-\d+(?:\.\d+)+$", "", dep)
                    self.assertIn(k, mods.CATALOG)
                    self.assertTrue(set(row["games"]) <= set(mods.CATALOG[k]["games"]))

    def test_fixed_sources(self):
        for value in (
            "http://github.com/",
            "https://other.invalid/",
            "https://github.com.invalid/",
        ):
            self.assertRaises(mods.DownloadError, mods.approved, value, mods.SITES)
        self.assertEqual(
            mods.approved("https://ccdn.thunderstore.io/", mods.SITES["thunderstore.io"]),
            "ccdn.thunderstore.io",
        )
        direct = next(item for item in mods.CATALOG.values() if item.get("download"))
        for bad in [
            {"size": mods.LIMIT + 1},
            {"sha256": ""},
            {"version": "latest"},
            {"download": "https://example.invalid/download"},
        ]:
            with patch.object(Path, "read_text", return_value=json.dumps([dict(direct, **bad)])):
                self.assertRaises(mods.DownloadError, mods.load_catalog)

    def test_no_arbitrary_download(self):
        client = mods.Downloads()
        with patch.object(mods, "fetch") as fetch:
            for raw in [
                dict(action="download", id="nexus-963"),
                dict(action="download", id="unknown"),
                dict(action="download", id="SMAPI", url="https://example.invalid"),
            ]:
                self.assertRaises(mods.DownloadError, client.handle, raw)
            fetch.assert_not_called()


class TransferTests(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.enterContext(patch.object(paths, "user_home", return_value=Path(root.name) / "Youxia"))
        self.folder = paths.section("downloads")
        self.raw = package()
        self.row = sample(self.raw)
        self.stop = threading.Event()
        self.fetch = self.enterContext(
            patch.object(mods, "fetch", return_value=response(self.raw, len(self.raw)))
        )
        self.history = []

    def transfer(self):
        return mods.transfer(self.row, self.folder, self.history.append, self.stop)

    def assert_failure(self, message):
        with self.assertRaisesRegex(mods.DownloadError, message):
            self.transfer()
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_success_and_reuse(self):
        out = self.transfer()
        self.assertEqual(out.read_bytes(), self.raw)
        self.assertEqual(out.suffix, ".zip")
        self.assertEqual(self.history[-1], len(self.raw))
        self.assertEqual(out, self.transfer())
        self.fetch.assert_called_once_with(self.row["download"])
        self.assertEqual(list(self.folder.iterdir()), [out])

    def test_unchanged_existing_file(self):
        old = self.folder / mods.filename(self.row)
        old.write_bytes(b"keep me")
        with self.assertRaisesRegex(mods.DownloadError, "保留原文件"):
            self.transfer()
        self.fetch.assert_not_called()
        self.assertEqual(old.read_bytes(), b"keep me")

    def test_mismatch_and_partial_cleanup(self):
        self.row["sha256"] = "0" * 64
        self.assert_failure("SHA-256")
        self.row = sample(self.raw)
        self.fetch.return_value = response(self.raw[:-4])
        self.assert_failure("SHA-256")
        self.fetch.return_value = response(self.raw + b"more")
        self.assert_failure("超过预期")
        self.fetch.return_value = response(self.raw, len(self.raw) + 1)
        self.assert_failure("大小已变化")

    def test_cancel(self):
        self.stop.set()
        self.assert_failure("取消")
        self.stop.clear()
        self.fetch.return_value = response(self.raw)

        def cancel(n):
            self.stop.set()

        with self.assertRaisesRegex(mods.DownloadError, "取消"):
            mods.transfer(self.row, self.folder, cancel, self.stop)
        self.assertFalse(list(self.folder.iterdir()))

    def test_unsafe_archive_never_released(self):
        unsafe = package("../unexpected.txt")
        self.row = sample(unsafe)
        self.fetch.return_value = response(unsafe)
        self.assert_failure("结构异常")

    def test_invalid_zip(self):
        raw = b"unexpected contents"
        self.row = sample(raw)
        self.fetch.return_value = response(raw)
        with self.assertRaises(zipfile.BadZipFile):
            self.transfer()
        self.assertFalse(list(self.folder.iterdir()))

    def test_download_lifecycle(self):
        released = threading.Event()
        waiting = threading.Event()

        def block(url):
            waiting.set()
            released.wait(4)
            return response(self.raw)

        self.fetch.side_effect = block
        key = self.row["id"]
        self.enterContext(patch.object(mods, "CATALOG", {key: self.row}))
        client = mods.Downloads()
        self.addCleanup(client.close)
        self.addCleanup(released.set)
        request = {"id": key, "action": "download"}
        client.handle(request)
        self.assertTrue(waiting.wait(2))
        worker = client.workers[key]
        self.assertTrue(client.busy())
        self.assertEqual(client.handle(request)[key]["state"], "fetching")
        released.set()
        worker.join(4)
        self.assertFalse(client.busy())
        self.fetch.assert_called_once()
        self.assertEqual(client.handle({"action": "list"})["jobs"][key]["state"], "ready")
        (self.folder / mods.filename(self.row)).unlink()
        self.assertEqual(client.snapshot(refresh=True), {})


if __name__ == "__main__":
    unittest.main()
