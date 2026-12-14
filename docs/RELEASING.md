# 构建和发布游匣

候选版的标签格式为 `v1.0.0-rc.4`。以下流程分开准备源码、验证 Windows 程序和正式发布。默认构建不会上传到 GitHub。

## 本机生成附件

在 Windows x64 上使用 Python 官方发行版的 CPython 3.15 x64。先在仓库根目录按 [README](../README.md) 运行离线测试和构建命令。依赖文件锁定 Windows 构建工具的版本和摘要。开发环境中定制过的 Python 标准库可能依赖额外文件，需重新跑 EXE 自检。

`tools/build.py` 从明确的文件清单构建。`dist` 内用于分发的文件如下。

|文件|用途|
|---|---|
|`Youxia-1.0.0-rc.4-windows-x64.zip`|推荐给玩家，含 EXE、操作说明、隐私说明和第三方声明|
|`Youxia.exe`|同一 Windows 可执行文件，内嵌运行时许可|
|`Youxia-1.0.0-rc.4-source.zip`|独立、带仓库根目录的源码快照，含隐藏的 GitHub 配置，不含历史或构建目录|
|`SHA256SUMS.txt`|前三个文件的 SHA-256|

`dist/_work` 仅用于本机打包，可能含本机路径，不要发布。签名或改变文件后需重新生成对应 ZIP 和摘要。

## 浏览器验收

Windows 自带的 Edge 可用于界面测试。开发者安装 Node.js 24 后，在独立测试目录安装 Playwright。示例使用 PowerShell，从仓库根目录执行。测试会启动无头 Edge 和本机服务，在临时目录创建虚构档案，不读真实游戏库。外部请求均会被拦截并报告。

```powershell
npm install --prefix .\build\ui --no-save --ignore-scripts playwright@1.62.1
$env:NODE_PATH = (Resolve-Path .\build\ui\node_modules).Path
node tests/ui_smoke.cjs --source
node tests/ui_smoke.cjs
```

第一条测试运行源码，第二条测试运行已构建的 EXE。可设置 `YOUXIA_SCREENSHOTS` 到临时目录，人工检查示例截图。若本机防护产品注入脚本，先核对原始页面与请求域名。可通过 `YOUXIA_EXPECT_BLOCKED_SCRIPT` 仅指定已确认的注入脚本主机名，此类脚本仍会被拦截并单独报告，其他站外请求继续判为失败。

## 验收

- [ ] 在干净目录解压源码，确认 `.github`、许可、截图、目录和测试齐全。检查 Git 暂存内容，排除个人偏好、回执、真实游戏目录、构建日志和下载包。
- [ ] 运行 `python -B -m unittest discover -s tests -v` 和 `python -B tools/catalog.py --check`。用 Node 对 `src` 下的所有 JavaScript 文件运行 `node --check`，再运行 `node --test tests/team_compare.test.cjs tests/mods.test.cjs`。
- [ ] 运行 `python -B tools/verify_release.py`，核对清单中的三份附件、随附许可、两个 ZIP 的成员、源文件内容和常见隐私痕迹。脚本不识别图片文字或 EXE 中的压缩代码。人工复核截图与程序内资源。
- [ ] 构建后运行 `python -B tools/verify_exe.py`。该测试在临时目录运行成品，清空子进程的 Python 搜索环境，覆盖示例库、空目录、中文安装路径、HTTPS 初始化、离线回执、刷新、偏好和退出。只通过本地回环连接访问测试窗口的服务。
- [ ] 在装有 Edge、Node.js 和 Playwright 的测试环境中运行 `node tests/ui_smoke.cjs --source`，再对构建结果运行 `node tests/ui_smoke.cjs`。检查主题和列表读回、窗口变化、手势、键盘、联机回执和数据隔离。可用 `YOUXIA_EXE` 指定待验收的程序，用 `YOUXIA_SCREENSHOTS` 指定临时截图目录。
- [ ] 需要核查真实发布源时，单独运行 `python -B tools/catalog.py --check --verify-downloads`。它联网从原始来源获取所有直下包，检查大小、摘要、ZIP 结构与 CRC，临时目录在检查后清理。另用 EXE 对每个来源至少点一次下载。没有通过的项目先排查或暂时取消直下。
- [ ] 在另一台 Windows x64 电脑或干净虚拟机上解压 Windows ZIP。无需安装 Python，测试双击、关闭、空库、已有 Steam、刷新、实际授权的联机回执和两个下载来源。分别记录测试环境、结果和未验证范围。
- [ ] 对照 [第三方声明](../THIRD_PARTY.md)、[隐私说明](../PRIVACY.md) 和 [更新记录](../CHANGELOG.md)。确认示例截图没有账号、路径或真实好友资料。
- [ ] 核对 SHA-256。若发布方具有签名证书，可在重新生成发布包前进行签名。未签名版本请明确说明。

## GitHub

1. 仅以解压后包含 `README.md` 和 `.github` 的 `Youxia` 文件夹为仓库根目录。不要把所在工作区、旧版数据或 `dist` 一并提交。核对提交作者、许可、仓库可见性和文件列表。
2. 工作流使用只读仓库内容权限，在 Windows runner 上执行离线测试、构建和 EXE 自检。测试结果和产物见 Actions。它不会创建公开 Release。
3. 在获得发布许可并确认验收结果后，再为对应提交创建预发布版本。说明目标 Windows 版本、未签名状态和已知限制。将同一次构建生成的附件与摘要一起上传，避免混用不同构建的 SHA-256。
4. 从发布页回读并校验文件。GitHub 自动生成的源码下载与自制源码包格式不同，校验清单只适用于清单中列出的文件。
