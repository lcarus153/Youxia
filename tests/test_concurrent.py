"""Exercise profile writes from two independent Windows processes."""
import os
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))
import main
import party
import inventory
import paths

FIRST = "3527290"
SECOND = "413150"


def member(state, name, stamp, store):
    card = dict(format=inventory.FORMAT, name=name, games=[dict(id=FIRST, state="owned")])
    return party.handle(
        state, dict(action="member", rev=state.rev, stamp=stamp, card=card), store
    )


def worker(home, kind):
    state = main.State(True)
    party.view(state)
    original = main.store

    def delayed(path, data):
        # Pause inside the read/modify/write sequence, before the atomic replace.
        (home / "writing").touch()
        deadline = time.monotonic() + 8
        while not (home / "competing").exists():
            if time.monotonic() > deadline:
                raise TimeoutError("Competing process did not start")
            time.sleep(0.015)
        time.sleep(0.25)
        original(path, data)

    if kind == "party":
        member(state, "first", "", delayed)
    else:
        with patch.object(main, "store", delayed):
            state.save(dict(action="stars", rev=state.rev, id=FIRST, value=True))


class ProfileWrites(unittest.TestCase):
    def setUp(self):
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.enterContext(patch.dict(os.environ, {"LOCALAPPDATA": str(self.home)}))
        self.state = main.State(True)
        party.view(self.state)

    def race(self, kind, operation):
        args = [sys.executable, "-B", str(Path(__file__).resolve()), "--worker", kind]
        with subprocess.Popen(args, cwd=self.home, creationflags=subprocess.CREATE_NO_WINDOW) as p:
            try:
                deadline = time.monotonic() + 15
                while not (self.home / "writing").exists():
                    if p.poll() is not None or time.monotonic() > deadline:
                        self.fail("Could not pause the first writer")
                    time.sleep(0.02)
                (self.home / "competing").touch()
                operation()
            finally:
                if p.poll() is None:
                    p.wait(timeout=12)
            self.assertEqual(p.returncode, 0)

    def test_stale_window_cannot_report_a_lost_save(self):
        def compete():
            with self.assertRaisesRegex(inventory.Invalid, "另一个窗口"):
                member(self.state, "second", "", main.store)

        self.race("party", compete)
        latest = party.view(self.state)["roster"]
        self.assertEqual([m["card"]["name"] for m in latest["members"]], ["first"])
        member(self.state, "second", latest["stamp"], main.store)
        saved = party.view(main.State(True))["roster"]
        self.assertEqual([m["card"]["name"] for m in saved["members"]], ["first", "second"])

    def test_concurrent_stars_are_merged(self):
        self.race("prefs", lambda: self.state.save(
            dict(action="stars", rev=self.state.rev, id=SECOND, value=True)
        ))
        self.assertCountEqual(main.State(True).prefs["stars"], [FIRST, SECOND])

    def test_failed_store_does_not_block_retry(self):
        def fail(path, data):
            raise OSError("simulated write error")

        with self.assertRaises(OSError):
            member(self.state, "first", "", fail)
        saved = member(self.state, "second", "", main.store)
        self.assertEqual(saved["members"][0]["card"]["name"], "second")

    def test_corrupt_preferences_are_preserved(self):
        self.state.path.write_bytes(b'{"stars":[')
        with self.assertRaisesRegex(inventory.Invalid, "原文件"):
            self.state.save(dict(action="stars", rev=self.state.rev, id=FIRST, value=True))
        self.assertEqual(self.state.path.read_bytes(), b'{"stars":[')

    def test_busy_profile_times_out_without_blocking_another_profile(self):
        with paths.profile_lock(self.state.path):
            with self.assertRaises(paths.ProfileBusy):
                with paths.profile_lock(self.state.path, timeout=0.03):
                    self.fail("Competing writer must wait")
            with paths.profile_lock(self.state.party_file, timeout=0.03):
                self.assertFalse(self.state.party_file.exists())


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--worker":
        worker(Path(os.environ["LOCALAPPDATA"]), sys.argv[2])
    else:
        unittest.main()
