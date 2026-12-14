"""Render the public source list. Network verification is always an explicit option."""

import argparse
import json
import re
import sys
import tempfile
import threading
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
import library
import mods

# These are observations about the specified original version, not permission to repackage it.
NOTICES = {
    ("RayShadow-PeakSuite", "1.1.9"): "MIT",
    ("snowybunny-PeakAMap", "1.3.1"): "MIT",
    ("PxntxrezStudio-ValuableInspector", "1.1.1"): "MIT",
    ("YMC_MHZ-MoreHead", "1.4.6"): "代码附 MIT，模型和材质另见 ASSET_LICENSE.txt",
    ("Zehs-REPOLib", "4.5.1"): "MIT",
    ("UIInfoSuite2", "2.3.7"): "看到 LevelUp 音效声明，不能据此推断整包许可",
    (
        "SMAPI",
        "4.5.2",
    ): "[上游源代码许可](https://github.com/Pathoschild/SMAPI/blob/develop/LICENSE.txt)，安装器另含组件",
    ("ValheimModding-YamlDotNet", "16.3.1"): "内含 YamlDotNet 许可文本",
    ("DropPod-LookingGlass", "1.16.4"): "LGPL v3 文本",
    ("Rune580-Risk_Of_Options", "2.8.6"): "LGPL v3 文本",
    ("LavaGang-MelonLoader", "0.7.3"): "Apache 2.0 文本",
}


def dependencies(catalog):
    """Validate direct edges and produce a stable, dependency-first order per project."""
    edges, children = [], {}
    for key, row in catalog.items():
        if not isinstance(row.get("requires"), list):
            raise ValueError(f"Expected a list of dependencies for {key}")
        children[key] = []
        for raw in row["requires"]:
            if not isinstance(raw, str):
                raise ValueError(f"Expected a dependency ID for {key}")
            dep = re.sub(r"-[0-9]+(?:\.[0-9]+)+$", "", raw)
            target = catalog.get(dep)
            if not target:
                raise ValueError(f"Unlisted dependency {raw} in {key}")
            if dep in children[key]:
                raise ValueError(f"Repeated dependency {dep} in {key}")
            if not set(row["games"]).issubset(target["games"]):
                raise ValueError(f"Unrelated game for dependency {dep} in {key}")
            children[key].append(dep)
            declared = raw[len(dep) + 1 :] or None
            listed = target.get("version")
            edges.append(
                {
                    "project": key,
                    "dependency": dep,
                    "declared": declared,
                    "listed": listed,
                    "status": (
                        "unspecified" if not declared or not listed
                        else "same" if declared == listed else "different"
                    ),
                    "project_source": row["source"],
                    "dependency_source": target["source"],
                }
            )
    orders = {}

    def visit(key, stack):
        if key in stack:
            raise ValueError("Dependency cycle " + " -> ".join((*stack, key)))
        if key not in orders:
            sequence = {}
            for dep in children[key]:
                sequence.update(dict.fromkeys(visit(dep, (*stack, key))))
                sequence[dep] = None
            orders[key] = list(sequence)
        return orders[key]

    for key in catalog:
        visit(key, ())
    return {
        "projects": len(catalog),
        "declarations": len(edges),
        "differences": sum(x["status"] == "different" for x in edges),
        "unspecified": sum(x["status"] == "unspecified" for x in edges),
        "edges": edges,
        "order": orders,
    }


def document(report=None):
    if report is None:
        report = dependencies(mods.CATALOG)
    rows = list(mods.CATALOG.values())
    ids = list(dict.fromkeys(g for m in rows for g in m["games"]))
    direct = sum("download" in r for r in rows)
    lines = [
        "# 模组目录与原始来源",
        "",
        f"收录 {len(ids)} 款游戏的 {len(rows)} 个独立项目，其中 {direct} 个提供固定版本 ZIP，{len(rows) - direct} 个仅提供网页入口。同一组件可能服务多款游戏。",
        "",
        "点击项目名打开原始发布页。表中版本是游匣固定的下载版本，开发者可能已发布更新。请核对游戏分支、依赖及联机规则。下载不会安装任何文件。",
        "",
        "许可一列记录列出版本的附件或上游声明。“未确认”表示未确认整包再分发许可。附有许可文本也不意味着其中所有资源采用相同许可。游匣没有把这些文件打入仓库、安装程序或联机包。更多说明见 [第三方声明](../THIRD_PARTY.md)。",
        "",
        "`src/mods.json` 记录下载地址、完整 SHA-256、原始大小和依赖。下方校验表可用于手工复核。维护者在仓库根目录运行 `python -B tools/catalog.py --check` 就能离线比对文档。",
        "",
    ]
    for game in ids:
        lines += [
            f"## {library.CATALOG[game]['title']}",
            "",
            "|项目|发布者或平台|用途|版本|许可线索|",
            "|---|---|---|---|---|",
        ]
        for m in rows:
            if game not in m["games"]:
                continue
            version = m.get("version", "仅网页")
            notice = NOTICES.get(
                (m["id"], version), "未确认" if "download" in m else "由作者页说明"
            )
            lines.append(
                f"|[{m['name']}]({m['source']})|{m['author']}|{m['kind']}|{version}|{notice}|"
            )
        lines.append("")
    lines += [
        "## 前置依赖版本核对",
        "",
        f"目录共 {report['declarations']} 条直接依赖声明。其中 {report['differences']} 条声明与目录版本不同，"
        f"{report['unspecified']} 条缺少可比版本。差异仅供逐项核对，不能据此判定不兼容。"
        "点开下表中的项目名和前置名可查看各自的来源。",
        "",
        "运行 `python -B tools/catalog.py --check --report` 可离线输出 JSON，包含所有声明、版本对比及去重后的前置核对顺序。"
        "顺序根据目录生成，实际操作请按各项目的说明进行。",
        "",
        "|项目|前置|声明版本|目录版本|",
        "|---|---|---|---|",
    ]
    for edge in report["edges"]:
        if edge["status"] != "different":
            continue
        parent = mods.CATALOG[edge["project"]]
        target = mods.CATALOG[edge["dependency"]]
        lines.append(
            f"|[{parent['name']}]({parent['source']})|[{target['name']}]({target['source']})|"
            f"{edge['declared']}|{edge['listed']}|"
        )
    lines += [
        "",
        "## 原始 ZIP 的 SHA-256",
        "",
        "按文件名查找。每一行依次为校验值和文件名。",
        "",
        "```text",
    ]
    for m in rows:
        if "download" in m:
            lines.append(f"{m['sha256']}  {mods.filename(m)}")
    lines += ["```", ""]
    return "\n".join(lines)


def verify():
    """Fetch and read each approved ZIP in temporary storage, without extracting any files."""
    failed = []
    items = [m for m in mods.CATALOG.values() if "download" in m]
    for row in items:
        try:
            with tempfile.TemporaryDirectory(prefix="youxia-check-") as folder:
                target = mods.transfer(row, Path(folder), lambda n: None, threading.Event())
                with zipfile.ZipFile(target) as archive:
                    if (
                        sum(f.file_size for f in archive.infolist()) > 256 * 1024 * 1024
                        or archive.testzip()
                    ):
                        raise ValueError("invalid zip")
                print("OK", row["id"], flush=True)
        except Exception as e:
            # Network exception strings can include temporary signed URLs.
            detail = str(e) if isinstance(e, mods.DownloadError) else type(e).__name__
            print("FAILED", row["id"], detail, flush=True)
            failed.append(row["id"])
    if failed:
        raise SystemExit("Failed packages: " + ", ".join(failed))
    print(f"Verified {len(items)} packages.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--check", action="store_true", help="Fail if MOD_SOURCES.md needs updating."
    )
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument(
        "--report", action="store_true",
        help="Print the offline dependency report as JSON without rewriting the source list.",
    )
    modes.add_argument(
        "--verify-downloads",
        action="store_true",
        help="Download pinned packages into temporary storage and verify them.",
    )
    args = parser.parse_args()
    output = ROOT / "docs/MOD_SOURCES.md"
    try:
        report = dependencies(mods.CATALOG)
    except ValueError as exc:
        raise SystemExit(str(exc)) from exc
    expected = document(report)
    if args.check:
        if not output.is_file() or output.read_text("utf8") != expected:
            raise SystemExit("Run python -B tools/catalog.py to refresh docs/MOD_SOURCES.md")
    elif not args.report:
        output.write_text(expected, "utf8", newline="\n")
    if args.report:
        print(json.dumps(report, indent=2))
    if args.verify_downloads:
        verify()
