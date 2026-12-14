"""Exercise the release checker without PyInstaller or an actual executable."""

import hashlib
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import verify_release as release


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        build = release.build
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.dist = self.root / "dist"
        self.dist.mkdir()
        self.exe = self.dist / "Youxia.exe"
        self.exe.write_bytes(b"MZ synthetic fixture")
        self.windows = self.dist / f"Youxia-{build.VERSION}-windows-x64.zip"
        self.sums = self.dist / "SHA256SUMS.txt"
        self.enterContext(patch.object(build, "BASE", self.root))
        files = {name: b"Sample\r\n" for name in release.WINDOWS_DOCS}
        for name in build.EXTRA:
            files["licenses/" + name] = b"Third party notice\r\n"
        files["LICENSE"] = b"MIT License\r\n"
        files["requirements-build.txt"] = b"pyinstaller==6.0 --hash=sha256:example\r\n"
        files["src/mock.png"] = b"\x89PNG\r\n\xff"
        files["src/mock.py"] = b"print('ok')\r\n"
        for name, data in files.items():
            (self.root / name).parent.mkdir(exist_ok=True, parents=True)
            (self.root / name).write_bytes(data)
        self.enterContext(patch.object(build, "SOURCE_FILES", tuple(files)))
        self.source = build.source_zip(self.dist)
        self.payload = {name: files[name] for name in release.WINDOWS_DOCS}
        self.payload["Youxia.exe"] = self.exe.read_bytes()
        self.payload["先读我.txt"] = files["docs/WINDOWS.md"]
        for name in build.EXTRA:
            self.payload["licenses/" + name] = files["licenses/" + name]
        self.payload["licenses/Youxia-MIT.txt"] = files["LICENSE"]
        self.payload["licenses/Python.txt"] = b"PYTHON SOFTWARE FOUNDATION LICENSE VERSION 2"
        self.payload["licenses/PyInstaller.txt"] = b"Bootloader Exception"
        self.payload["licenses/runtime.json"] = json.dumps(
            dict(app=build.VERSION, arch="win-x64", pyinstaller="6.0", python="3.15.0", openssl="3")
        ).encode()
        self.pack()

    def pack(self):
        with zipfile.ZipFile(self.windows, "w") as archive:
            for name, value in self.payload.items():
                archive.writestr(name, value)
        self.checksums()

    def checksums(self):
        self.sums.write_text(
            "".join(
                f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n"
                for p in (self.exe, self.source, self.windows)
            ),
            "ascii",
        )

    def test_valid_including_text_lf_and_binary_bytes(self):
        release.verify(self.dist)

    def test_bad_hash_and_missing_or_duplicate_entry(self):
        lines = self.sums.read_text("ascii").splitlines()
        for bad in (lines[:-1], [lines[0], *lines[:-1]], [*lines, lines[0]]):
            self.sums.write_text("\n".join(bad), "ascii")
            self.assertRaises(ValueError, release.verify, self.dist)
        self.checksums()
        self.exe.write_bytes(b"MZ change")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            release.verify(self.dist)

    def test_new_hashes_cannot_hide_stale_or_unlisted_files(self):
        self.payload["Youxia.exe"] = b"MZ alternate"
        self.pack()
        with self.assertRaisesRegex(ValueError, "executable differ"):
            release.verify(self.dist)
        self.payload["Youxia.exe"] = self.exe.read_bytes()
        self.payload["profiles/example.json"] = b"{}"
        self.pack()
        with self.assertRaisesRegex(ValueError, "ZIP member"):
            release.verify(self.dist)
        del self.payload["profiles/example.json"]
        self.pack()
        with zipfile.ZipFile(self.source, "a") as archive:
            archive.writestr("Youxia/build.log", "extra")
        self.checksums()
        with self.assertRaisesRegex(ValueError, "ZIP member"):
            release.verify(self.dist)

    def test_changed_source_is_rejected(self):
        (self.root / "src/mock.py").write_bytes(b"print('new')\n")
        with self.assertRaisesRegex(ValueError, "Source snapshot"):
            release.verify(self.dist)

    def test_checksum_refresh_cannot_hide_broken_zip_crc(self):
        # The mock Windows ZIP stores uncompressed binary data.
        contents = self.windows.read_bytes()
        self.windows.write_bytes(contents.replace(b"MZ synthetic", b"MZ SYNTHETIC", 1))
        self.checksums()
        with self.assertRaises(zipfile.BadZipFile):
            release.verify(self.dist)

    def test_notice_and_runtime_validation(self):
        for name in ("Youxia-MIT.txt", "Python.txt", "PyInstaller.txt", "runtime.json"):
            with self.subTest(name=name), patch.dict(self.payload, {"licenses/" + name: b"{}"}):
                self.pack()
                self.assertRaises(ValueError, release.verify, self.dist)

    def test_possible_personal_data_is_rejected_without_echoing_values(self):
        for text in ("C:" + "/Users/" + "private-name", "7656" + "119" + "0" * 10, "a" + "@b.dev"):
            with self.subTest():
                with self.assertRaises(ValueError) as caught:
                    release.check_privacy("README.md", text.encode())
                self.assertNotIn(text, str(caught.exception))
        profile = ("D:" + "/Users/" + "private-name").encode("utf-16-le")
        self.assertRaises(ValueError, release.check_privacy, "Youxia.exe", profile)
