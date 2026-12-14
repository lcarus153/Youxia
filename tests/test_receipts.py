"""Offline receipt privacy and compatibility tests. All identities and games are fixtures."""

import io
import json
import shutil
import subprocess
import sys
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
import inventory
import share


def game(app):
    return dict(id=app, name="Puzzle", english="Puzzle", modes=["multi"], plan={})


class ReceiptTests(unittest.TestCase):
    def test_unshared_empty_and_incomplete_are_distinct(self):
        entries = [dict(id=str(i), state="installed") for i in range(1, 4)]
        entries[0].update(partial=True, workshopUpdate=True)
        entries[1].update(mods=[])
        entries[2].update(mods=[], partial=True, workshopUpdate=True)
        data = dict(format=inventory.FORMAT, name="Team", games=entries)
        result = inventory.friend_card(data)
        first, empty, partial = result["games"]
        self.assertIsNone(first["mods"])
        self.assertFalse(first["partial"] or first["workshopUpdate"])
        self.assertEqual(empty["mods"], [])
        self.assertFalse(empty["partial"])
        self.assertEqual(partial["mods"], [])
        self.assertTrue(partial["partial"] and partial["workshopUpdate"])
        self.assertEqual(inventory.friend_card(result), result)

    def test_bundle_only_lists_chosen_workshop_items(self):
        mods = [
            dict(key="ws:100", v="12", name="Selected", hash=""),
            dict(key="ws:200", v="23", name="Unlisted", hash=""),
            dict(key="bep:sample.dll", v="1", name="Sample", hash="f" * 64),
        ]
        request = dict(mode="online", size=2, ws=["ws:100"])
        for include in (False, True):
            with self.subTest(include=include), patch.object(share, "save_file") as saved:
                share.game_bundle(game("10"), {"mods": mods}, dict(request, includeMods=include))
                with zipfile.ZipFile(io.BytesIO(saved.call_args.args[-1])) as bundle:
                    guide = bundle.read("先看这里.html").decode()
                    blank = bundle.read("联机回执.html").decode()
                self.assertIn("Selected", guide)
                self.assertNotIn("Unlisted", guide)
                self.assertEqual("Sample" in guide, include)
                self.assertEqual("f" * 12 in guide, include)
                self.assertNotIn("ws:100", blank)
                self.assertNotIn("f" * 64, blank)

    def test_export_limits_checked_before_saving(self):
        with self.assertRaises(inventory.Invalid):
            share.card([game(str(i)) for i in range(1, 2002)])
        req = dict(action="self", name="旅伴", ids=["10"])
        mine = {"10": dict(id="10", state="installed", mods=[])}
        with patch.object(share, "save_file") as saved, patch.object(share, "MAX_RECEIPT_BYTES", 10):
            with self.assertRaises(inventory.Invalid):
                share.export(req, [game("10")], mine)
            saved.assert_not_called()

    def run_form(self, verify):
        if not shutil.which("node"):
            self.skipTest("Node.js is required to exercise the form script")
        # Exercise the generated script with a tiny DOM and read-only library stand-ins.
        page = share.card([game("10"), game("20"), game("30")]).decode()
        script = page.split("<script>", 1)[1].split("</script>", 1)[0]
        setup = """
        const assert = require('node:assert/strict');
        const fields = new Map();
        const document = {
          querySelector(key) {
            if (!fields.has(key)) fields.set(key, {
              value: '', checked: false, focus() {}, showModal() {},
            });
            return fields.get(key);
          },
          querySelectorAll() { return []; },
        };
        const window = { showDirectoryPicker: async () => ({name: 'steamapps'}) };
        """
        result = subprocess.run(
            [shutil.which("node"), "-"],
            input="'use strict';\n" + setup + script + verify,
            encoding="utf-8",
            capture_output=True,
            timeout=15,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout

    def test_real_form_script_respects_choice_and_previews_the_export(self):
        verify = """
        (async () => {
          $('#nickname').value = 'Team';
          const choose = (id, value) => $('#games').onchange({target: {dataset: {id}, value}});
          const mod = {key: 'bep:fox.dll', name: 'Fox', v: '1', hash: 'c'.repeat(64),
                       update: false, extra: 'private-value'};
          const state = {id: '10', state: 'installed', build: '3', mods: [mod],
                         workshopUpdate: true, localPath: 'private-value'};
          detected.set('10', state);
          $('#mods').checked = true;
          choose('10', 'installed');
          choose('20', 'installed');
          choose('30', 'owned');
          assert.ok(!build().includes('private-value'));
          $('#review').onclick();
          const review = $('#receipt').innerHTML;
          assert.ok(review.includes(mod.key) && review.includes(mod.hash));
          assert.ok(review.includes('工坊待更新') && review.includes('未附模组信息'));
          choose('10', '');
          $('#mods').checked = false;
          $('#mods').onchange();
          $('#mods').checked = true;
          $('#mods').onchange();
          choose('10', 'installed');
          assert.ok(!build().includes(mod.key));
          choose('10', '');
          const asked = [];
          dir = async () => ({});
          file = async (folder, name) => { asked.push(name); return null; };
          await $('#scan').onclick();
          assert.deepEqual(asked, ['appmanifest_20.acf']);
          assert.equal(JSON.parse(build()).games.length, 2);
          process.stdout.write(build());
        })().catch(e => { console.error(e); process.exitCode = 1; });
        """
        card = inventory.friend_card(json.loads(self.run_form(verify)))
        installed, owned = card["games"]
        self.assertIsNone(installed["mods"])
        self.assertEqual(owned, {"id": "30", "state": "owned"})

    def rescan(self, checks):
        # Different pickers create new JS objects for one directory. The handle identity
        # lives in isSameEntry, even though both drives have a folder named steamapps.
        setup = r"""
        (async () => {
          $('#nickname').value = 'Guest';
          $('#filter').value = 'all';
          const choose = (id, value) => $('#games').onchange({target: {dataset: {id}, value}});
          const games = () => JSON.parse(build()).games.sort((a,b) => Number(a.id)-Number(b.id));
          const entry = (drive, name, methods = {}) => ({
            name, drive,
            async isSameEntry(other) {
              if (drive === 'expired') throw Error('unavailable');
              return other.drive === drive && name === other.name;
            },
            async getDirectoryHandle() { throw { name: 'NotFoundError' }; },
            async getFileHandle() { throw { name: 'NotFoundError' }; },
            async *values() {},
            ...methods,
          });
          async function scan(drive, ids = {}, options = {}) {
            const common = entry(drive, 'common', {
              async getDirectoryHandle(name) {
                if (options.noFolder) throw {name:'NotFoundError'};
                return entry(drive, name);
              },
            });
            const apps = entry(drive, 'steamapps', {
              async getDirectoryHandle(name) {
                if (options.unreadable) throw {name:'NotAllowedError'};
                if (options.noCommon || name !== 'common') throw {name:'NotFoundError'};
                return common;
              },
              async getFileHandle(name) {
                const id = name.match(/^appmanifest_(\d+)\.acf$/)?.[1];
                if (!(id in ids)) throw {name:'NotFoundError'};
                if (ids[id] === 'error') throw {name:'NotReadableError'};
                const text = '"AppState" { "appid" "' + id + '" "installdir" "Game' + id +
                  '" "stateflags" "4" "buildid" "' + ids[id] + '" }';
                return {getFile: async () => ({size:text.length, text:async () => text})};
              },
            });
            const root = entry(drive, 'SteamLibrary', {
              async getDirectoryHandle(name) {
                assert.equal(name, 'steamapps');
                return apps;
              },
            });
            window.showDirectoryPicker = async () => options.nested ? apps : root;
            await $('#scan').onclick();
          }
        """
        self.run_form(setup + checks + """
        })().catch(e => { console.error(e); process.exitCode = 1; });
        """)

    def test_rescan_replaces_only_one_library_and_recovers_other_copy(self):
        self.rescan("""
          await scan('A', {10:'101', 20:'102'});
          await scan('B', {20:'202', 30:'203'});
          assert.deepEqual(games().map(g => g.build), ['101','202','203']);
          await scan('B', {30:'204'}, {nested:true});
          assert.deepEqual(games().map(g => g.build), ['101','102','204']);
          await scan('A', {});
          assert.deepEqual(games().map(g => g.build), ['204']);
          assert.match($('#message').textContent, /已撤下/);
          assert.ok(!build().includes('steamapps'));
          await scan('B', {});
          assert.equal(mine.size, 0);
          assert.equal(build(), undefined);
        """)

    def test_rescan_read_failures_retract_stale_data_but_picker_cancel_preserves_it(self):
        self.rescan("""
          await scan('A', {10:'1', 20:'2'});
          window.showDirectoryPicker = async () => { throw {name:'AbortError'}; };
          await $('#scan').onclick();
          assert.deepEqual(games().map(g => g.build), ['1','2']);
          await scan('A', {10:'error', 20:'3'});
          assert.deepEqual(games().map(g => g.build), ['3']);
          assert.match($('#message').textContent, /读取失败/);
          for (const options of [{noFolder:true}, {noCommon:true}, {unreadable:true}]) {
            await scan('B', {30:'4'});
            await scan('B', {30:'4'}, options);
            assert.deepEqual(games().map(g => g.build), ['3']);
          }
          await scan('expired', {10:'11'});
          assert.match($('#message').textContent, /无法区分/);
          assert.deepEqual(games().map(g => g.build), ['11']);
        """)

    def test_rescan_preserves_manual_state_and_drops_cached_details_in_all_libraries(self):
        self.rescan("""
          $('#mods').checked = true;
          await scan('A', {10:'1',20:'2',30:'3'});
          await scan('B', {10:'4'});
          assert.deepEqual(games().map(g => g.mods), [[],[],[]]);
          $('#mods').checked = false;
          $('#mods').onchange();
          $('#mods').checked = true;
          $('#mods').onchange();
          await scan('B', {});
          assert.deepEqual(games().map(g => g.build), ['1','2','3']);
          assert.ok(games().every(g => !('mods' in g)));
          choose('10','owned');
          choose('10','installed');
          choose('20','owned');
          choose('30','');
          await scan('A', {20:'200',30:'300'});
          assert.deepEqual(games(), [{id:'10',state:'installed'}, {id:'20',state:'owned'}]);
          await scan('A', {10:'12',20:'200',30:'300'});
          assert.equal(games()[0].build, '12');
          assert.equal(games()[1].state, 'owned');
          assert.equal(games().length, 2);
        """)
