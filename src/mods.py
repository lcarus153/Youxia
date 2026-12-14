"""Curated downloads. Never accept an arbitrary URL, run a package or write to a game."""

import hashlib
import http.client
import json
import os
import re
import ssl
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

import paths


class DownloadError(ValueError):
    """Safe message for the local UI."""


SITES = {
    "github.com": {
        "github.com",
        "release-assets.githubusercontent.com",
        "objects.githubusercontent.com",
    },
    "thunderstore.io": {"thunderstore.io", "ccdn.thunderstore.io", "gcdn.thunderstore.io"},
}
LIMIT = 64 * 1024 * 1024


def approved(url, hosts):
    u = urllib.parse.urlsplit(url)
    if (
        u.scheme != "https"
        or u.netloc not in hosts
        or u.fragment
        or "\\" in url
        or any(ord(c) < 32 for c in url)
    ):
        raise DownloadError("来源地址不在允许列表中。")
    return u.netloc


def load_catalog():
    rows = json.loads((paths.ROOT / "mods.json").read_text("utf8"))
    catalog = {}
    for row in rows:
        key = row["id"]
        if (
            key in catalog
            or not re.fullmatch(r"[A-Za-z0-9_-]{1,70}", key)
            or not row["games"]
            or any(not re.fullmatch(r"[1-9][0-9]{0,9}", a) for a in row["games"])
        ):
            raise DownloadError("模组目录编号有误。")
        approved(row["source"], {*SITES, "www.nexusmods.com"})
        if "download" in row:
            host = approved(row["download"], SITES)
            uri = urllib.parse.urlsplit(row["download"])
            if (
                not re.fullmatch(r"\d+(\.\d+){1,4}", row["version"])
                or not re.fullmatch("[0-9a-f]{64}", row["sha256"])
                or type(row["size"]) is not int
                or not 0 < row["size"] <= LIMIT
                or uri.query
                or ".." in uri.path
                or approved(row["source"], SITES) != host
            ):
                raise DownloadError("固定版本或文件校验信息有误。")
            if host == "thunderstore.io":
                expected = (
                    "/package/download/" + key.replace("-", "/", 1) + "/" + row["version"] + "/"
                )
                if uri.path != expected:
                    raise DownloadError("包名与下载信息不一致。")
            elif not re.fullmatch(
                r"/[\w.-]+/[\w.-]+/releases/download/v?[\d.]+/[\w.-]+\.zip", uri.path
            ):
                raise DownloadError("仅支持 GitHub 正式发布的 ZIP 附件。")
        catalog[key] = row
    return catalog


CATALOG = load_catalog()


class Redirects(urllib.request.HTTPRedirectHandler):
    max_redirections = 4

    def __init__(self, hosts):
        super().__init__()
        self.hosts = hosts

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        approved(newurl, self.hosts)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download_client(permitted):
    """Also exercised by the offline frozen-build smoke test."""
    try:
        context = ssl.create_default_context()
        if context.verify_mode != ssl.CERT_REQUIRED or not context.check_hostname:
            raise DownloadError("系统证书验证不可用，已停止下载。")
        return urllib.request.build_opener(
            Redirects(permitted), urllib.request.HTTPSHandler(context=context)
        )
    except OSError as exc:
        raise DownloadError("无法加载 HTTPS 证书环境，请检查系统证书或更新游匣。") from exc


def fetch(url):
    permitted = SITES[approved(url, SITES)]
    client = download_client(permitted)
    request = urllib.request.Request(
        url, headers={"User-Agent": "Youxia/1.0 (Windows; mod download)"}
    )
    reply = client.open(request, timeout=30)
    try:
        approved(reply.geturl(), permitted)
        if reply.status != 200:
            raise DownloadError("来源没有返回完整文件。")
        return reply
    except Exception:
        reply.close()
        raise


def filename(row):
    return f"{row['id']}-{row['version']}.zip"


def matches(file, row):
    if not file.is_file() or file.is_symlink() or file.stat().st_size != row["size"]:
        return False
    digest = hashlib.sha256()
    with file.open("rb") as stream:
        for block in iter(lambda: stream.read(262144), b""):
            digest.update(block)
    return digest.hexdigest() == row["sha256"]


def transfer(row, folder, progress, stop):
    """Write a private temporary first. On Windows rename refuses to replace other files."""
    target = folder / filename(row)
    if matches(target, row):
        return target
    if target.exists() or target.is_symlink():
        raise DownloadError("同名文件与目录记录不同，已保留原文件。请先移走它再重试。")
    digest, count = hashlib.sha256(), 0
    part = None
    deadline = time.monotonic() + 300
    try:
        with fetch(row["download"]) as response:
            length = response.headers.get("Content-Length")
            if length and (not length.isdigit() or int(length) != row["size"]):
                raise DownloadError("来源文件大小已变化。请查看作者页或更新游匣。")
            with tempfile.NamedTemporaryFile(
                dir=folder, prefix=".yx-", suffix=".part", delete=False
            ) as fp:
                part = Path(fp.name)
                while True:
                    if stop.is_set():
                        raise DownloadError("已取消下载。")
                    if time.monotonic() > deadline:
                        raise DownloadError("下载用时过长，请稍后重试。")
                    buf = response.read(131072)
                    if not buf:
                        break
                    count += len(buf)
                    if count > row["size"]:
                        raise DownloadError("文件超过预期大小，已放弃下载。")
                    fp.write(buf)
                    digest.update(buf)
                    progress(count)
        if count != row["size"] or digest.hexdigest() != row["sha256"]:
            raise DownloadError("文件未通过 SHA-256 校验，未保留这次下载。请先看作者页。")
        with zipfile.ZipFile(part) as zf:
            if not zf.namelist() or any(
                n.startswith(("/", "\\")) or ":" in n or ".." in n.replace("\\", "/").split("/")
                for n in zf.namelist()
            ):
                raise DownloadError("压缩包文件结构异常，已停止保存。")
        if stop.is_set():
            raise DownloadError("已取消下载。")
        if os.name == "nt":
            part.rename(target)
        else:
            os.link(part, target)
        return target
    finally:
        if part is not None:
            part.unlink(missing_ok=True)


class Downloads:
    def __init__(self):
        self.lock = threading.RLock()
        self.jobs = {}
        self.cancel = {}
        self.workers = {}
        self.slots = threading.BoundedSemaphore(2)

    def snapshot(self, refresh=False):
        with self.lock:
            if refresh:
                folder = paths.section("downloads")
                for key, row in CATALOG.items():
                    if "download" not in row or key in self.cancel:
                        continue
                    if matches(folder / filename(row), row):
                        self.jobs[key] = dict(state="ready", have=row["size"], file=filename(row))
                    elif self.jobs.get(key, {}).get("state") == "ready":
                        self.jobs.pop(key, None)
            return {k: dict(v) for k, v in self.jobs.items()}

    def run(self, key, stop):
        row = CATALOG[key]

        def setstate(**kwargs):
            with self.lock:
                self.jobs[key].update(kwargs)

        try:
            with self.slots:
                if stop.is_set():
                    raise DownloadError("已取消下载。")
                setstate(state="fetching")
                for attempt in range(2):
                    try:
                        target = transfer(
                            row, paths.section("downloads"), lambda n: setstate(have=n), stop
                        )
                        break
                    except urllib.error.HTTPError as exc:
                        if attempt or exc.code not in (502, 503, 504):
                            raise
                    except (urllib.error.URLError, TimeoutError, http.client.HTTPException) as exc:
                        if attempt or isinstance(
                            getattr(exc, "reason", None), ssl.SSLCertVerificationError
                        ):
                            raise
                    if stop.wait(1.5):
                        raise DownloadError("已取消下载。")
                    setstate(state="fetching", have=0)
                setstate(state="ready", file=target.name, have=row["size"])
        except DownloadError as exc:
            setstate(state="error", error=str(exc))
        except urllib.error.HTTPError as exc:
            setstate(state="error", error=f"来源返回 HTTP {exc.code}。请稍后重试或查看作者页。")
        except (urllib.error.URLError, TimeoutError, ssl.SSLError, http.client.HTTPException):
            setstate(state="error", error="暂时连不上发布源。可以重试或前往作者页。")
        except zipfile.BadZipFile:
            setstate(state="error", error="无法读取 ZIP 结构，已放弃保存。")
        except OSError as exc:
            code = getattr(exc, "winerror", None) or exc.errno or "-"
            setstate(
                state="error", error=f"保存下载时遇到系统错误 {code}，请检查磁盘空间和目录权限。"
            )
        except Exception:
            setstate(state="error", error="下载中断，请重新核对来源。")
        finally:
            with self.lock:
                self.cancel.pop(key, None)
                self.workers.pop(key, None)

    def handle(self, request):
        action = request.get("action")
        if action == "list":
            # No URLs for downloads or game data come from the browser.
            public = [{k: v for k, v in row.items() if k != "download"} for row in CATALOG.values()]
            return {"catalog": public, "jobs": self.snapshot(refresh=True)}
        if action == "status":
            return self.snapshot()
        if action == "folder":
            os.startfile(str(paths.section("downloads")))
            return {"ok": True}
        key = request.get("id")
        if (
            not isinstance(key, str)
            or key not in CATALOG
            or "download" not in CATALOG[key]
            or set(request) != {"id", "action"}
            or action not in ("download", "cancel")
        ):
            raise DownloadError("请选择目录里支持直下的模组。")
        with self.lock:
            if action == "cancel":
                if key in self.cancel:
                    self.cancel[key].set()
            elif key not in self.cancel:
                if len(self.cancel) >= 10:
                    raise DownloadError("下载队列已满，请等当前任务完成。")
                self.cancel[key] = threading.Event()
                self.jobs[key] = {"state": "queued", "have": 0}
                worker = threading.Thread(
                    target=self.run, args=(key, self.cancel[key]), daemon=True
                )
                self.workers[key] = worker
                worker.start()
            return self.snapshot()

    def busy(self):
        with self.lock:
            return bool(self.cancel)

    def close(self):
        with self.lock:
            for event in self.cancel.values():
                event.set()
            pending = list(self.workers.values())
        for worker in pending:
            worker.join(timeout=3)
