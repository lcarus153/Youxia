"""Build a single-file Windows app from a fixed allowlist. No machine profiles."""

import argparse
import hashlib
import json
import os
import platform
import shutil
import ssl
import subprocess
import sys
import zipfile
from importlib.metadata import distribution
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
SRC = BASE / "src"
sys.path.insert(0, str(SRC))
from paths import VERSION

DATA = (
    "index.html",
    "style.css",
    "motion.js",
    "mark.svg",
    "alpine.png",
    "postcards.png",
    "shelf.js",
    "team.css",
    "team.js",
    "mods.css",
    "mods.js",
    "game.ico",
    "catalog.json",
    "mods.json",
    "friend.template",
)
EXTRA = (
    "OpenSSL.txt",
    "libffi.txt",
    "bzip2.txt",
    "zlib.txt",
    "zlib-ng.txt",
    "Expat.txt",
    "liblzma.txt",
    "mpdecimal.txt",
)
NOTICES = ("Youxia-MIT.txt", "Python.txt", "PyInstaller.txt", "runtime.json", *EXTRA)
SOURCE_FILES = (
    ".editorconfig",
    ".gitattributes",
    ".gitignore",
    ".github/workflows/windows.yml",
    ".github/ISSUE_TEMPLATE/bug.md",
    ".github/ISSUE_TEMPLATE/catalog.md",
    ".github/PULL_REQUEST_TEMPLATE.md",
    "requirements-build.txt",
    "LICENSE",
    "README.md",
    "README.en.md",
    "PRIVACY.md",
    "SECURITY.md",
    "THIRD_PARTY.md",
    "CHANGELOG.md",
    "CONTRIBUTING.md",
    "docs/WINDOWS.md",
    "docs/QUICKSTART.en.md",
    "docs/MOD_SOURCES.md",
    "docs/RELEASING.md",
    "docs/home.png",
    "docs/dark.png",
    "docs/list.png",
    "docs/narrow.png",
    "docs/mods.png",
    "docs/team.png",
    "docs/compare.png",
    "docs/checklist.png",
    "docs/partial-update.png",
    "tools/build.py",
    "tools/catalog.py",
    "tools/verify_exe.py",
    "tools/verify_release.py",
    "tests/test_app.py",
    "tests/test_mods.py",
    "tests/test_catalog.py",
    "tests/test_concurrent.py",
    "tests/test_receipts.py",
    "tests/test_release.py",
    "tests/team_compare.test.cjs",
    "tests/mods.test.cjs",
    "tests/ui_smoke.cjs",
    *("licenses/" + name for name in EXTRA),
    *("src/" + name for name in DATA),
    *(
        "src/" + name + ".py"
        for name in ("main", "demo", "inventory", "library", "party", "paths", "share", "mods")
    ),
)


def source_zip(out):
    """Explicit public files only. Never recurse through a working directory or .git."""
    source = out / f"Youxia-{VERSION}-source.zip"
    files = sorted(SOURCE_FILES)
    if len(files) != len(set(files)):
        raise ValueError("Duplicate source archive entry")
    with zipfile.ZipFile(source, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name in files:
            original = BASE / name
            if not original.is_file() or original.resolve() != original or original.is_symlink():
                raise ValueError(f"Missing or redirected public source file: {name}")
            data = original.read_bytes()
            if original.suffix not in (".ico", ".png"):
                data = data.decode("utf8").replace("\r\n", "\n").encode("utf8")
            # No local timestamps, NTFS attributes or user metadata in the snapshot.
            item = zipfile.ZipInfo("Youxia/" + name, date_time=(2026, 1, 1, 0, 0, 0))
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            archive.writestr(item, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    return source


def resources(work):
    info = work / "version.txt"
    version = tuple(int(s) for s in VERSION.split("-")[0].split(".")) + (0,)
    info.write_text(
        f"""VSVersionInfo(ffi=FixedFileInfo(
          filevers={version},prodvers={version},mask=0x3f,flags=0x2,OS=0x40004,fileType=0x1,
          subtype=0x0,date=(0,0)),kids=[StringFileInfo([StringTable('080404B0',[
          StringStruct('CompanyName','Youxia contributors'),
          StringStruct('FileDescription','游匣 · Steam 个人游戏中心'),
          StringStruct('FileVersion','{VERSION}'),StringStruct('ProductVersion','{VERSION}'),
          StringStruct('InternalName','Youxia'),StringStruct('OriginalFilename','Youxia.exe'),
          StringStruct('ProductName','游匣 Youxia'),StringStruct('LegalCopyright','Copyright 2026 Youxia contributors')
          ])]),VarFileInfo([VarStruct('Translation',[2052,1200])])])""",
        "utf8",
    )
    licenses = work / "licenses"
    licenses.mkdir(exist_ok=True)
    shutil.copyfile(BASE / "LICENSE", licenses / "Youxia-MIT.txt")
    for name in EXTRA:
        shutil.copyfile(BASE / "licenses" / name, licenses / name)
    shutil.copyfile(Path(sys.base_prefix) / "LICENSE.txt", licenses / "Python.txt")
    dist = distribution("pyinstaller")
    copy = next(f for f in dist.files if f.name == "COPYING.txt" and ".dist-info" in str(f))
    shutil.copyfile(dist.locate_file(copy), licenses / "PyInstaller.txt")
    meta = {
        "app": VERSION,
        "python": platform.python_version(),
        "openssl": ssl.OPENSSL_VERSION,
        "pyinstaller": dist.version,
        "arch": "win-x64",
    }
    (licenses / "runtime.json").write_text(json.dumps(meta, indent=2) + "\n", "utf8")
    return info, licenses


def build(out):
    if (
        sys.platform != "win32"
        or sys.maxsize < 2**32
        or platform.machine().lower() not in ("amd64", "x86_64")
    ):
        raise RuntimeError("Use 64-bit Python on a Windows x64 host.")
    work = out / "_work"
    work.mkdir(parents=True, exist_ok=True)
    version, licenses = resources(work)
    args = [
        sys.executable,
        "-I",
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onefile",
        "--windowed",
        "--noupx",
        "--name",
        "Youxia",
        "--distpath",
        str(out),
        "--workpath",
        str(work / "obj"),
        "--specpath",
        str(work),
        "--version-file",
        str(version),
        "--icon",
        str(SRC / "game.ico"),
        "--exclude-module",
        "tkinter",
        "--exclude-module",
        "unittest",
        "--exclude-module",
        "pydoc",
        "--exclude-module",
        "doctest",
    ]
    for name in DATA:
        args.extend(["--add-data", str(SRC / name) + os.pathsep + "."])
    for name in NOTICES:
        args.extend(["--add-data", str(licenses / name) + os.pathsep + "licenses"])
    args.append(str(SRC / "main.py"))
    subprocess.run(args, cwd=BASE, check=True)
    return out / "Youxia.exe", licenses


def release(out, exe, licenses):
    bundle = out / f"Youxia-{VERSION}-windows-x64.zip"
    with zipfile.ZipFile(bundle, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        archive.write(exe, "Youxia.exe")
        for name in NOTICES:
            archive.write(licenses / name, "licenses/" + name)
        for name in (
            "PRIVACY.md",
            "THIRD_PARTY.md",
            "CHANGELOG.md",
            "docs/WINDOWS.md",
            "docs/QUICKSTART.en.md",
            "docs/MOD_SOURCES.md",
        ):
            archive.write(BASE / name, name)
        archive.write(BASE / "docs" / "WINDOWS.md", "先读我.txt")
    source = source_zip(out)
    lines = [
        f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}" for p in (exe, bundle, source)
    ]
    (out / "SHA256SUMS.txt").write_text("\n".join(lines) + "\n", "ascii")
    print("\n".join(lines))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, default=BASE / "dist")
    parser.add_argument("--exe-only", action="store_true", help="Skip the distribution ZIP")
    options = parser.parse_args()
    output = options.out.resolve()
    executable, notices = build(output)
    if not options.exe_only:
        release(output, executable, notices)
