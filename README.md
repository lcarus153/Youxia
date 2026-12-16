# 游匣 · Youxia

今晚玩什么，谁还没装，谁的模组版本对不上？游匣把这三件事放在同一张联机清单里。朋友用浏览器就能回复，双方都不用注册新账号。

**Windows x64 · 简体中文 · 1.0.0-rc.5 · [MIT](LICENSE)**

[官网与三人演示](https://lcarus153.github.io/Youxia/zh/) · [备用官网](https://youxia.racingnacre4.chatgpt.site/zh/) · [下载 Windows x64 候选版](https://github.com/lcarus153/Youxia/releases/tag/v1.0.0-rc.5)

[English](README.en.md) · [下载与使用](docs/WINDOWS.md) · [模组来源](docs/MOD_SOURCES.md) · [隐私说明](PRIVACY.md) · [更新记录](CHANGELOG.md)

![游匣首页，示例游戏库中的今晚推荐、最近玩过和游玩统计](docs/home.png)

## 用手机或电脑约一局

打开[网页组局](https://lcarus153.github.io/Youxia/zh/play/)，选你已安装的游戏和总人数，把邀请私发给队友。每个人填昵称和安装情况，把回复链接私发回来。房主用原浏览器打开或粘贴回复，确认后就能看到全员已装的游戏。网页为手填模式，核对构建号、模组请用 Windows 版。

网页组局不要求注册，数据保存在创建邀请的浏览器里。链接可还原，请勿公开发布。网页回复和桌面联机码不能混用。[网页源代码](https://github.com/lcarus153/Youxia/tree/website/docs/party)

## 先试一局

1. 使用对应版本的 `Youxia-1.0.0-rc.5-windows-x64.zip`，全部解压，双击 `Youxia.exe`。如果暂时没有发布附件，可以按下方步骤从源码运行。
2. 游匣读取本机 Steam 已安装的游戏。手边没有 Steam 时，选 **体验示例库**。已有游戏库时，点侧栏底部的 **本机 Steam**。窄窗口中可在页面底部点 **体验模式**。
3. 在体验模式下打开 **好友联机 → 试试三人核对**。切换两位示例队友，看看版本不同和清单没读全时，分别该做什么。

成品内置 Python 运行环境。无需单独安装 Python、登录游匣或填写 Steam 密码。界面优先使用 Edge 应用窗口。以上截图来自体验模式，插图、时长和安装记录均为示例。本机模式优先显示 Steam 已有的封面。

## 找游戏

- 点首页推荐图右上角的筛选按钮，选择人数和玩法。可以排除当前游戏或恢复之前排除的游戏。
- 在“最近玩过”左右拖动，或让卡片获得焦点后用左右方向键切换。按 `/` 搜索名称或 App ID。
- 在“全部游戏”和“想玩清单”切换封面网格与列表。右上角的半圆图标可以选择浅色、深色或跟随系统。排列和外观会按档案保存。

<details>
<summary>查看深色首页、列表和窄窗口</summary>

![深色外观](docs/dark.png)

![按累计时长排列的游戏列表](docs/list.png)

![窄窗口中的底部导航](docs/narrow.png)

</details>

## 朋友没装游匣也能一起选

在 **好友联机** 中生成一份离线填表，只勾选准备一起玩的游戏。朋友打开 HTML，手动填写或选择自己的 Steam 库，再把回执发回来。导入后能看到谁已经安装、谁还要下载，以及双方主动分享的版本差异。

内置 **102 款游戏**的玩法资料，支持在线组队、远程同乐和本地同屏。房主能给扩员模组设置自定义人数。联机包只包含说明和回执，发送由你决定。游戏许可、跨平台联机和实际房间容量仍取决于游戏与当前版本。

![好友联机页，按人数和玩法筛选并准备开局](docs/team.png)

好友这次只回复了一款游戏？选择 **仅更新本次游戏**，其余记录会保留。对方发来完整的新清单时，可改选 **整份替换**。保存前能看到哪些游戏会移除。

<details>
<summary>查看好友清单更新示例</summary>

![已有两款游戏，又收到一款时的清单预览](docs/partial-update.png)

</details>

## 开局前，谁还需要做什么

在 **联机准备** 里选一位队友，勾选 **只看待核对**。例如，松针的游戏构建号和房主不同，指南针模组也有版本差异。山茶的扫描没有读全，先请队友确认清单里没显示的项目。

![三人示例中的构建号和模组差异](docs/compare.png)

点 **分工清单** 即可逐人查看建议。复制前可选择是否带上昵称和模组名。默认使用队友编号，清单中不附文件摘要。

<details>
<summary>查看分工清单示例</summary>

![主动勾选昵称和模组名后的清单预览](docs/checklist.png)

</details>

## 按游戏找模组

在 **模组推荐** 搜索 `LookingGlass`，点项目名称，展开 **前置核对**。游匣从基础组件开始列出直接和间接依赖，合并重复项，保留各项目声明的版本。点进任何一项都能查看来源，再返回原来的位置。版本有差异时，请对照作者的兼容说明。

|范围|本版内容|
|---|---|
|覆盖游戏|PEAK、R.E.P.O.、星露谷物语、英灵神殿、致命公司、ROUNDS、雨中冒险 2、Schedule I|
|目录|50 个独立项目，含功能模组、加载器和依赖库|
|一键下载|44 个固定版本 ZIP 直接从 GitHub Releases 或 Thunderstore 获取|
|网页入口|6 个 Nexus Mods 项目由用户在作者页获取，可能需要登录|

**一键下载只保存选中的 ZIP。** 游匣比对长度和 SHA-256 后保存，支持取消、重试和识别已下载文件。前置依赖要分别获取，游匣不会自动解压、执行或改动游戏目录。体验模式里的下载也会获取真实文件。

![模组推荐页，游戏列表、模组用途、依赖和下载按钮](docs/mods.png)

## 数据与使用边界

- 游戏库、时长、偏好和好友清单在本机处理。游匣不要求 Steam Web API 密钥，不设账号服务、广告或使用统计上报。
- 只统计当前安装的游戏。时长和标签依赖本机缓存，没有可用记录时部分数据会为空。不能据此推断完整购买历史或好友实时在线状态。
- 扫描结果是安装线索，文件相同也不能保证模组已启用或联机兼容。外部模组可能含可执行代码，安装前请核对来源、版本、规则并保留存档副本。
- 游匣是独立的社区工具，与 Valve、游戏厂商和模组作者没有官方隶属关系。第三方作品的权利与许可见 [第三方声明](THIRD_PARTY.md)。

## 从源码运行

在 Windows 上安装标准 CPython 3.15 x64，在项目根目录打开 PowerShell。运行应用只依赖标准库。

```powershell
python -B src\main.py --demo
python -B src\main.py
```

需要指定库根目录时可运行 `python -B src\main.py --steam "E:\SteamLibrary"`，路径换成实际目录。手动选择库时只读取安装信息，不关联个人时长。

## 测试与打包

完整测试还需要 Node.js 24。下面的构建命令只在项目的虚拟环境中安装打包依赖。

```powershell
python -B -m unittest discover -s tests -v
node --test tests/team_compare.test.cjs tests/mods.test.cjs
python -B tools\catalog.py --check
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --require-hashes --only-binary=:all: -r requirements-build.txt
.\.venv\Scripts\python.exe -B tools\build.py
.\.venv\Scripts\python.exe -B tools\verify_exe.py
.\.venv\Scripts\python.exe -B tools\verify_release.py
```

构建结果在 `dist`，包括 EXE、Windows 压缩包、独立源码包和 `SHA256SUMS.txt`。测试默认不访问外部模组平台。GitHub Actions 只生成测试构件，不自动创建 Release。

欢迎提交玩法勘误和原作者发布页。请先看 [贡献指南](CONTRIBUTING.md)、[问题报告](SECURITY.md) 和 [发布检查](docs/RELEASING.md)。
