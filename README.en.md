# Youxia · 游匣

**Which game can we play tonight, and who still needs an update?** Youxia compares installed Steam games, game builds and optional mod inventories on Windows. A friend can send a reply from a local HTML form without installing Youxia or creating an account.

[Plan a game in your browser](https://lcarus153.github.io/Youxia/play/) · [Website and interactive demo](https://lcarus153.github.io/Youxia/) · [Alternate site](https://youxia.racingnacre4.chatgpt.site/) · [Windows x64 release candidate](https://github.com/lcarus153/Youxia/releases/tag/v1.0.0-rc.5)

[简体中文](README.md) · [English walkthrough](docs/QUICKSTART.en.md) · [Mod catalog](docs/MOD_SOURCES.md) · [MIT license](LICENSE)

**1.0.0-rc.5 · Windows x64 · Simplified Chinese interface**
The screenshots use fictional libraries and players. Use the half-circle button at the top right for light, [dark](docs/dark.png) or system appearance. The library supports a grid and a [list](docs/list.png). Each profile remembers these choices. The English walkthrough includes the Chinese control labels.

![Choosing a game for a group in the demo library](docs/team.png)

## Take a one-minute tour

Extract `Youxia-1.0.0-rc.5-windows-x64.zip` and run `Youxia.exe`. If no binary is available yet, use the source commands below. The Windows build is unsigned. Verify the file against the published SHA-256 list and use a source you trust.

1. Choose **体验示例库** in an empty library or **本机 Steam** at the bottom of the sidebar (**体验模式** in a narrow window). You can also start with `Youxia.exe --demo`.
2. Open **好友联机 → 试试三人核对**. One teammate has an older game build and a different mod version. Another has an incomplete scan. Switch between them to see how the advice changes.
3. Choose **查看分工清单** for a list of next steps. Names and mod labels are opt-in. This example leaves your saved group untouched.

![Comparing two builds and switching between friends](docs/compare.png)

## What it can tell you

- Find games for the group size and play mode. The curated catalog includes 102 games. Ownership, online services and room limits still need confirmation.
- Share just the games you select. Compare reported build IDs, versions, Workshop entries and optional file hashes. A missing report, an incomplete scan and a detected mismatch are distinct results.
- Apply a partial reply to an existing friend while keeping other games, or explicitly replace the whole list. The preview shows the number of entries that will change or be removed.
- Review direct and indirect dependencies for 50 mod, loader and library projects across eight games. Inspect a dependency and return to the parent. A different listed version is a reason to check compatibility.
- Download 44 pinned ZIPs from their original sources with size and SHA-256 checks. Six other entries link to publisher pages. Youxia does not install, unpack or execute mods. Demo mode can download real files if you request them.

Youxia uses local Steam files. It has no account service or telemetry. It stores preferences and replies under `%LOCALAPPDATA%\Youxia`. Exported files and clipboard text are under your control. Review them before sharing. Only open HTML from trusted senders. See [privacy details](PRIVACY.md) and [third-party notices](THIRD_PARTY.md) in Chinese.

## Run and test

Use standard CPython 3.15 x64 on Windows. The application only requires the Python standard library. Node.js 24 runs the JavaScript tests. Run commands from the directory containing this file.

```powershell
python -B src/main.py --demo
python -B -m unittest discover -s tests -v
node --test tests/team_compare.test.cjs tests/mods.test.cjs
python -B tools/catalog.py --check --report
```

To build the Windows bundle, create an isolated environment and install the pinned build tools.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --require-hashes --only-binary=:all: -r requirements-build.txt
.\.venv\Scripts\python.exe -B tools/build.py
.\.venv\Scripts\python.exe -B tools/verify_exe.py
.\.venv\Scripts\python.exe -B tools/verify_release.py
```

## Contribute

Start with a source link, the game’s App ID, the relevant version, and what changed. Game facts live in `src/catalog.json`, mod metadata in `src/mods.json`. Rebuild the source index with `python -B tools/catalog.py`. Include a regression test for behavior changes. Do not attach game files, mod binaries or private inventories.

[Contribution guide](CONTRIBUTING.md) · [Release checklist](docs/RELEASING.md) · [Changes](CHANGELOG.md)

Report sensitive issues privately through the repository’s Security tab if available. Otherwise, request a private contact channel in an issue without posting sensitive details. See [SECURITY.md](SECURITY.md).

Youxia is an independent community project. Valve, game studios and mod authors are not affiliated with it.
