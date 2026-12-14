"""Check local release artifacts against the trusted checkout, without launching the app."""

import argparse
import hashlib
import json
import re
import stat
import zipfile
from pathlib import Path

if __package__:
    from . import build
else:
    import build


WINDOWS_DOCS = (
    "PRIVACY.md",
    "THIRD_PARTY.md",
    "CHANGELOG.md",
    "docs/WINDOWS.md",
    "docs/QUICKSTART.en.md",
    "docs/MOD_SOURCES.md",
)

# A basic review aid for plaintext and binary strings. Never echo matched values.
# It cannot inspect rasterized text or the compressed contents of the executable.
PRIVATE_MARKERS = {
    "profile path": re.compile(
        rb"(?:[a-z]:[\\/]+users[\\/]+|/(?:home|users)/)[\w.\x80-\xff-]", re.I
    ),
    "Steam account": re.compile(rb"(?<![0-9])7656119[0-9]{10}(?![0-9])"),
    "private key": re.compile(rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----"),
    "credential": re.compile(rb"(?:gh[pousr]_|github_pat_|sk-proj-)[a-zA-Z0-9_-]{28,}"),
}
EMAIL = re.compile(rb"\b[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}\b")


def check_privacy(name, data):
    if name.endswith((".exe", ".png", ".ico")):
        data = data.replace(b"\0", b"")  # Also catch ASCII text stored as UTF-16LE.
    for kind, pattern in PRIVATE_MARKERS.items():
        if pattern.search(data):
            raise ValueError(f"Check {name} for a possible {kind}")
    # Upstream license texts contain legitimate contact addresses.
    if not name.startswith("licenses/") and not name.endswith((".exe", ".png", ".ico")):
        if EMAIL.search(data):
            raise ValueError(f"Review email address in {name} before publication")


def checkout(name):
    path = build.BASE / name
    if path.is_symlink() or path.resolve(strict=True) != path:
        raise ValueError(f"Redirected source file: {name}")
    data = path.read_bytes()
    if path.suffix not in (".ico", ".png"):
        data = data.decode("utf-8").replace("\r\n", "\n").encode("utf-8")
    return data


def check_members(archive, expected):
    members = archive.infolist()
    if len(members) != len(set(expected)) or set(archive.namelist()) != set(expected):
        raise ValueError("Unexpected, missing or duplicate ZIP member")
    for item in members:
        if item.is_dir() or stat.S_ISLNK(item.external_attr >> 16):
            raise ValueError("Directories and symbolic links are not release files")
    # Every member is read in full below. ZipFile.read also checks the CRC.


def check_runtime(data):
    info = json.loads(data)
    if not isinstance(info, dict) or set(info) != {"app", "arch", "python", "openssl", "pyinstaller"}:
        raise ValueError("Invalid runtime metadata")
    if not all(isinstance(v, str) and v.strip() for v in info.values()):
        raise ValueError("Missing runtime version")
    if info["app"] != build.VERSION or info["arch"] != "win-x64":
        raise ValueError("Wrong app version or architecture")
    lock = checkout("requirements-build.txt").decode()
    if not re.search(r"(?m)^pyinstaller==" + re.escape(info["pyinstaller"]) + r"(?:\s|$)", lock):
        raise ValueError("PyInstaller version differs from build requirements")


def check_windows(bundle, executable):
    files = {name: name for name in WINDOWS_DOCS}
    files["先读我.txt"] = "docs/WINDOWS.md"
    files["licenses/Youxia-MIT.txt"] = "LICENSE"
    files.update({"licenses/" + name: "licenses/" + name for name in build.EXTRA})
    markers = {
        "licenses/Python.txt": b"PYTHON SOFTWARE FOUNDATION LICENSE",
        "licenses/PyInstaller.txt": b"Bootloader Exception",
    }
    runtime = "licenses/runtime.json"
    with zipfile.ZipFile(bundle) as archive:
        check_members(archive, [*files, *markers, runtime, "Youxia.exe"])
        if archive.read("Youxia.exe") != executable:
            raise ValueError("Windows ZIP and standalone executable differ")
        for name, original in files.items():
            data = archive.read(name).replace(b"\r\n", b"\n")
            if not data.strip() or data != checkout(original):
                raise ValueError(f"Missing or stale Windows attachment: {name}")
            check_privacy(name, data)
        for name, marker in markers.items():
            data = archive.read(name)
            if marker not in data:
                raise ValueError(f"Missing license text in {name}")
            check_privacy(name, data)
        data = archive.read(runtime)
        check_privacy(runtime, data)
        check_runtime(data)


def verify(dist):
    dist = Path(dist).resolve(strict=True)
    windows = f"Youxia-{build.VERSION}-windows-x64.zip"
    source = f"Youxia-{build.VERSION}-source.zip"
    expected = ("Youxia.exe", windows, source)
    sums = dist / "SHA256SUMS.txt"
    if any((dist / name).resolve(strict=True) != dist / name for name in (*expected, sums.name)):
        raise ValueError("Redirected release file")
    lines = sums.read_text("ascii").splitlines()
    if len(lines) != len(expected):
        raise ValueError("Incomplete or unexpected checksum list")
    for name in expected:
        with (dist / name).open("rb") as handle:
            digest = hashlib.file_digest(handle, "sha256").hexdigest()
        if f"{digest}  {name}" not in lines:
            raise ValueError(f"Missing or incorrect SHA-256 for {name}")
    executable = (dist / "Youxia.exe").read_bytes()
    if not executable.startswith(b"MZ"):
        raise ValueError("Missing Windows executable header")
    check_privacy("Youxia.exe", executable)
    check_windows(dist / windows, executable)
    with zipfile.ZipFile(dist / source) as archive:
        check_members(archive, ["Youxia/" + name for name in build.SOURCE_FILES])
        for name in build.SOURCE_FILES:
            data = archive.read("Youxia/" + name)
            if data != checkout(name):
                raise ValueError(f"Source snapshot differs from checkout: {name}")
            check_privacy(name, data)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", type=Path, default=build.BASE / "dist")
    try:
        verify(parser.parse_args().dist)
    except (OSError, ValueError, zipfile.BadZipFile, RuntimeError) as error:
        parser.exit(1, f"Release verification failed: {error}\n")
    print(f"Youxia {build.VERSION}: hashes, Windows ZIP, notices and "
          f"{len(build.SOURCE_FILES)} source files verified. Basic privacy scan passed.")
