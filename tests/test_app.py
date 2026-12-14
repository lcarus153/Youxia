"""Tests use only temporary data. No real Steam account or network services."""

import hashlib
import http.client
import json
import sys
import tempfile
import threading
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
import demo
import inventory
import library
import main
import party
import paths
import share


class LocalCase(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory(prefix="游匣 测试 ")
        self.addCleanup(root.cleanup)
        self.home = Path(root.name)
        self.steam = self.home / "Steam 根目录"
        self.enterContext(patch.object(paths, "user_home", return_value=self.home / "Youxia"))

    def game(self, app, root=None, title="Sample", flags=4):
        base = (root or self.steam) / "steamapps"
        folder = base / "common" / ("sample " + app)
        folder.mkdir(parents=True, exist_ok=True)
        (base / f"appmanifest_{app}.acf").write_text(
            f'''// example
            "AppState" {{ "appid" "{app}" "name" "{title}" "installdir" "{folder.name}"
            "StateFlags" "{flags}" "buildid" "43" "SizeOnDisk" "100" }}''',
            "utf-8-sig",
        )
        return folder

    def write_record(self, name, minutes):
        profile = self.steam / "userdata" / str(name) / "config" / "localconfig.vdf"
        profile.parent.mkdir(parents=True)
        profile.write_text(
            '"UserLocalConfigStore" { "Software" { "Valve" { "Steam" { "apps" { '
            '"3527290" { "Playtime" "' + str(minutes) + '" } } } } } }',
            "utf8",
        )


class LibraryTests(LocalCase):
    def test_demo_does_not_touch_steam(self):
        with patch.object(library, "find_steam", side_effect=AssertionError):
            state = main.State(True)
            self.assertTrue(state.data["demo"])
            self.assertEqual(len(state.ids), len(demo.SAMPLES))
            self.assertEqual(len(state.art), 3 * len(state.ids))
            self.assertEqual(len(state.ids), len(state.scan_inventory()))
            for picture in state.art.values():
                art = demo.illustration(*picture)
                self.assertTrue(art.startswith(b"<svg"))
                self.assertNotIn(b"<script", art)

    def test_no_steam_and_distinct_modes(self):
        state = main.State(steam=self.steam)
        self.assertFalse(state.ids)
        state.reload(example=True)
        raw = dict(rev=state.rev, action="stars", id="3527290", value=True)
        state.save(raw)
        self.game("3527290")
        state.reload(example=False)
        self.assertNotIn("stars", state.prefs)
        self.assertRaises(ValueError, state.save, raw)
        state.reload(example=True)
        self.assertEqual(state.prefs["stars"], ["3527290"])

    def test_appearance_preserves_existing_settings_and_is_profile_specific(self):
        state = main.State(True, steam=self.steam)
        original = {
            "stars": ["3527290"],
            "ignore": ["413150"],
            "picker": {"party": "3", "style": "coop"},
        }
        main.store(state.path, original)
        state.save(dict(rev=state.rev, action="theme", value="dark"))
        second = main.State(True, steam=self.steam)
        second.save(dict(rev=second.rev, action="view", value="list"))
        state.reload()
        self.assertEqual(state.prefs, dict(original, theme="dark", view="list"))
        self.game("3527290")
        state.reload(example=False)
        self.assertNotIn("theme", state.prefs)
        self.assertNotIn("view", state.prefs)
        state.save(dict(rev=state.rev, action="theme", value="light"))
        state.save(dict(rev=state.rev, action="view", value="grid"))
        state.reload(example=True)
        self.assertEqual(state.prefs, dict(original, theme="dark", view="list"))

    def test_visual_options_reject_unknown_values_without_overwriting(self):
        state = main.State(True, steam=self.steam)
        state.save(dict(rev=state.rev, action="theme", value="auto"))
        before = state.path.read_bytes()
        for name, bad in (("theme", "none"), ("view", "dark"), ("theme", []), ("view", None)):
            with self.assertRaises(ValueError):
                state.save(dict(rev=state.rev, action=name, value=bad))
        self.assertEqual(state.path.read_bytes(), before)
        main.store(state.path, dict(theme="invalid", view={}, stars=["3527290"]))
        self.assertEqual(main.preferences(state.path), {"stars": ["3527290"]})

    def test_demo_postcards_are_distinct_and_not_attached_to_local_games(self):
        state = main.State(True, steam=self.steam)
        games = state.data["games"]
        self.assertEqual(sorted(g["scene"] for g in games), list(range(12)))
        self.assertEqual(next(g["id"] for g in games if g["scene"] == 0), "3527290")
        self.game("3527290")
        state.reload(example=False)
        self.assertNotIn("scene", state.data["games"][0])
        self.assertFalse(state.data["games"][0]["pictures"])

    def test_multiple_libraries_and_missing_metadata(self):
        other = self.home / "Library 二"
        self.game("3527290")
        self.game("3527290", other)
        self.game("1234567", other, title="Fictional game")
        self.game("120", other, flags=0)
        self.game("228980")
        path = other.as_posix()
        apps = self.steam / "steamapps"
        (apps / "libraryfolders.vdf").write_text(
            f'"LibraryFolders" {{ "0" {{"path" "{path}"}} "1" "{path}" }}', "utf8"
        )
        (apps / "appmanifest_321.acf").write_text("invalid", "utf8")
        (apps / "appmanifest_444.acf").write_text(
            '"AppState" {"appid" "444" "StateFlags" "4" "name" "skip" "installdir" ".."}', "utf8"
        )
        cache = self.steam / "appcache"
        cache.mkdir()
        (cache / "appinfo.vdf").write_bytes(b"truncated")
        data, _, key = library.scan(self.steam, system=False)
        self.assertEqual({g["id"] for g in data["games"]}, {"1234567", "3527290"})
        self.assertTrue(key.startswith("custom-"))
        self.assertNotEqual(key, library.scan(other, system=False)[2])
        self.assertNotIn(str(self.home), json.dumps(data, ensure_ascii=False))
        self.assertEqual(data["excluded"], 1)
        self.assertIn("online", next(g for g in data["games"] if g["id"] == "3527290")["modes"])

    def test_active_only_and_custom_library(self):
        self.game("3527290")
        self.write_record(10001, 130)
        self.write_record(10002, 840)
        with patch.object(library, "reg", return_value=10001):
            first, _, id1 = library.scan(self.steam)
            self.assertEqual(first["games"][0]["minutes"], 130)
            self.assertNotIn("10001", json.dumps(first))
            self.assertEqual(library.scan(self.steam, system=False)[0]["games"][0]["minutes"], 0)
        with patch.object(library, "reg", return_value=10002):
            second, _, id2 = library.scan(self.steam)
            self.assertEqual(second["games"][0]["minutes"], 840)
            self.assertNotEqual(id1, id2)
        with patch.object(library, "reg", return_value=0):
            self.assertEqual(library.scan(self.steam)[0]["games"][0]["minutes"], 0)

    def test_inventory_reads_only_known_locations(self):
        peak = self.game("3527290")
        valley = self.game("413150")
        for sub in ("core/BepInEx.dll", "plugins/Puzzle.dll", "patchers/Library.dll"):
            dll = peak / "BepInEx" / sub
            dll.parent.mkdir(parents=True)
            dll.write_bytes(b"test fixture")
        for key in ("Disabled", "backup"):
            subfolder = peak / "BepInEx" / "plugins" / key
            subfolder.mkdir()
            (subfolder / "old.dll").write_bytes(b"ignore")
        (valley / "StardewModdingAPI.dll").write_bytes(b"sample")
        sample = valley / "Mods" / "Tester"
        sample.mkdir(parents=True)
        (sample / "manifest.json").write_text(
            '{"Name":"Garden", // comment\n"UniqueID":"Example.Garden","EntryDLL":"garden.dll","Version":"1.0",}',
            "utf8",
        )
        (sample / "garden.dll").write_bytes(b"garden")
        local = main.State(steam=self.steam).scan_inventory()
        self.assertEqual(
            {m["key"] for m in local["3527290"]["mods"]},
            {"bep:puzzle.dll", "bep:library.dll", "loader:bepinex"},
        )
        smapi = next(m for m in local["413150"]["mods"] if m["key"] == "smapi:example.garden")
        self.assertEqual(smapi["hash"], hashlib.sha256(b"garden").hexdigest())
        self.assertNotIn(str(self.home), str(local))

    def test_workshop_updates(self):
        self.game("3527290")
        folder = self.steam / "steamapps/workshop"
        obj = folder / "content/3527290/12000"
        obj.mkdir(parents=True)
        (obj / "sample.txt").write_text("placeholder", "utf8")
        (folder / "appworkshop_3527290.acf").write_text(
            '"AppWorkshop" { "appid" "3527290" "WorkshopItemsInstalled" { "12000" { "manifest" "4" } } '
            '"WorkshopItemDetails" { "12000" { "latest_manifest" "5" } } }',
            "utf8",
        )
        result = main.State(steam=self.steam).scan_inventory()["3527290"]
        self.assertEqual(result["mods"][0]["key"], "ws:12000")
        self.assertTrue(result["workshopUpdate"])


class PartyTests(LocalCase):
    def setUp(self):
        super().setUp()
        self.state = main.State(True)
        self.rev = self.state.rev
        self.member = dict(
            format=inventory.FORMAT, name="旅伴", games=[dict(id="3527290", state="installed")]
        )
        self.call("view")

    def call(self, action, **kw):
        return party.handle(self.state, dict(action=action, rev=self.rev, **kw), main.store)

    def test_member_save_read_remove_and_stale_edit(self):
        saved = self.call("member", stamp="", card=self.member)
        self.assertEqual(saved, self.call("view")["roster"])
        self.assertRaises(inventory.Invalid, self.call, "member", stamp="", card=self.member)
        self.assertRaises(
            inventory.Invalid, self.call, "member", stamp=saved["stamp"], card=self.member
        )
        self.assertRaises(
            inventory.Invalid, self.call, "range", stamp=saved["stamp"], id="3527290", value=[9, 2]
        )
        after = self.call("remove", stamp=saved["stamp"], uid=saved["active"][0])
        self.assertEqual(after["active"], [])
        self.assertEqual(after["members"], [])

    def test_allowlisted_receipt(self):
        record = self.member["games"][0]
        record.update(
            extra="hidden", mods=[dict(key="bep:puzzle.dll", name="Puzzle", unknown="hidden")]
        )
        result = inventory.friend_card(dict(**self.member, extra="hidden"))
        self.assertNotIn("hidden", str(result))
        self.assertRaises(
            inventory.Invalid, inventory.friend_card, dict(self.member, games=[record, record])
        )
        record["mods"][0]["hash"] = "incomplete"
        self.assertRaises(inventory.Invalid, inventory.friend_card, self.member)

    def test_bundle_has_no_binaries_or_personal_snapshot(self):
        args = dict(id="3527290", mode="online", size=2, resources=True)
        self.assertRaises(inventory.Invalid, self.call, "pack", kits=["kit"], **args)
        self.assertRaises(inventory.Invalid, self.call, "self", ids=["3527290"], name="旅伴")
        result = self.call("pack", **args)
        with zipfile.ZipFile(share.folder() / result["file"]) as z:
            self.assertEqual(sorted(z.namelist()), sorted(["先看这里.html", "联机回执.html"]))
            info = z.read("先看这里.html").decode("utf8")
            self.assertIn("thunderstore.io", info)
            self.assertNotIn("/package/download/", info)
            self.assertNotIn(str(self.home), info)
            self.assertNotIn(self.rev, info)
            self.assertNotIn("/*INVENTORY*/", z.read("联机回执.html").decode("utf8"))
            self.assertIn(inventory.FORMAT, z.read("联机回执.html").decode("utf8"))
        receipt = share.card([dict(id="42", name="</script>测试", english="A & B")]).decode("utf8")
        self.assertNotIn("</script>测试", receipt)

    def test_personal_export_excludes_details_unless_selected(self):
        self.game("3527290")
        self.state = main.State(steam=self.steam)
        self.rev = self.state.rev
        self.call("view")
        result = self.call("self", ids=["3527290"], name="旅伴")
        data = json.loads((share.folder() / result["file"]).read_text("utf8"))
        self.assertIsNone(data["games"][0]["mods"])
        self.assertNotIn("minutes", str(data))
        self.assertNotIn("path", str(data))


class HttpTests(LocalCase):
    def setUp(self):
        super().setUp()
        self.state = main.State(True, self.steam)
        self.server = main.ThreadingHTTPServer(("127.0.0.1", 0), main.Handler)
        self.server.state = self.state
        self.addCleanup(self.server.server_close)
        thread = threading.Thread(target=self.server.serve_forever, args=(0.02,), daemon=True)
        thread.start()
        self.addCleanup(self.server.shutdown)
        self.origin = f"http://127.0.0.1:{self.server.server_port}"

    def request(self, method, path, raw=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        try:
            conn.request(
                method,
                self.state.route + path,
                None if raw is None else json.dumps(raw),
                headers or {},
            )
            res = conn.getresponse()
            return res.status, res.read(), res.headers
        finally:
            conn.close()

    def test_local_route_and_static_files(self):
        for asset in main.FILES:
            code, content, headers = self.request("GET", asset)
            self.assertEqual(code, 200)
            self.assertTrue(content)
            self.assertEqual(headers["Referrer-Policy"], "no-referrer")
        for hidden in ["catalog.json", "mods.json", "main.py", "friend.template", "game.dll"]:
            self.assertEqual(self.request("GET", hidden)[0], 404)
        self.assertEqual(
            self.request("GET", "data", headers={"Host": "unexpected.invalid"})[0], 404
        )
        self.assertEqual(self.request("POST", "refresh", {})[0], 403)
        self.assertEqual(
            self.request("POST", "refresh", {}, {"Origin": "https://example.invalid"})[0], 403
        )
        self.assertEqual(
            self.request("POST", "prefs", {"action": "stars"}, {"Origin": self.origin})[0], 400
        )
        self.assertEqual(self.request("POST", "refresh", {}, {"Origin": self.origin})[0], 200)

    def test_catalog_downloads_are_server_selected(self):
        def post(obj):
            return self.request("POST", "mods", obj, {"Origin": self.origin})

        code, body, _ = post({"action": "list"})
        self.assertEqual(code, 200)
        doc = json.loads(body)
        self.assertEqual(set(doc["names"]), set(self.state.data["modGames"]))
        self.assertTrue(all("download" not in m for m in doc["catalog"]))
        self.assertEqual(post({"action": "download", "id": "unknown"})[0], 400)
        self.assertEqual(
            post({"action": "download", "id": "SMAPI", "url": "https://example.invalid"})[0], 400
        )


if __name__ == "__main__":
    unittest.main()
