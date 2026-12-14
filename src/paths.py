"""Locate immutable resources and private state separately, including one-file builds."""

import errno
import msvcrt
import os
import stat
import time
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parent
APP = "Youxia"
VERSION = "1.0.0-rc.4"


class ProfileBusy(Exception):
    """The other writer has not finished within the bounded wait."""


@contextmanager
def profile_lock(path, timeout=3.0):
    """Serialize read/modify/replace across processes, using a stable sibling file.

    Never lock the JSON itself. Its file identity changes at each os.replace.
    Windows releases the byte-range lock when the handle or process exits.
    """
    sidecar = path.with_suffix(".lock")
    deadline = time.monotonic() + timeout
    with sidecar.open("a+b", buffering=0) as handle:
        handle.seek(0)
        while True:
            try:
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
                break
            except OSError as error:
                if error.errno not in (errno.EACCES, errno.EAGAIN, errno.EDEADLK):
                    raise
                if time.monotonic() >= deadline:
                    raise ProfileBusy("另一个窗口正在保存，未写入更改。请稍后刷新再试。") from error
                time.sleep(0.025)
        try:
            yield
        finally:
            msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)


def user_home():
    base = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local")
    if not base.is_absolute():
        raise OSError("无法定位用户数据目录。")
    return base / APP


def directory(base):
    base = Path(base)
    base.mkdir(parents=True, exist_ok=True)
    meta = base.lstat()
    if (
        not base.is_dir()
        or base.is_symlink()
        or getattr(meta, "st_file_attributes", 0)
        & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 1024)
    ):
        raise OSError("目标不是普通文件夹。")
    return base


def section(name):
    if name not in ("profiles", "shares", "downloads", "demo"):
        raise ValueError("未知数据目录。")
    return directory(directory(user_home()) / name)
