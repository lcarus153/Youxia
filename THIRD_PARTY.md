# 第三方内容与许可边界

[MIT 许可](https://opensource.org/license/mit)适用于本仓库贡献者有权许可的游匣代码、界面和原创示例插图。Windows 构建的依赖、其他商标、游戏、模组和资源各有自己的许可。以下说明记录本版的分发选择。

## Steam 与游戏

游匣是独立工具，不代表 Valve、Steam、游戏开发商或模组作者。Steam 及相关标识的权利归 Valve 所有。游戏名、App ID 和项目名用于识别兼容的产品。品牌使用可参考 [Steam 品牌指南](https://partner.steamgames.com/doc/marketing/branding)。

仓库和发布包不包含 Steam 客户端、Steamworks SDK、游戏本体、从用户缓存提取的封面、真实游戏统计或存档。README 截图在体验模式中生成。使用本机库时，封面由用户自己的 Steam 缓存提供。玩法文字为简要说明，资料来源可在对应的联机详情中查看。

## 界面资源

`src/alpine.png` 和 `src/postcards.png` 使用 OpenAI 图像生成工具为游匣制作，分别用于示例推荐、空库引导和示例卡片。示例画面与游戏实际画面可能不同。游匣图标与界面线条图标随项目提供，字体取自操作系统。上述资源均随程序本地加载。

## 模组与加载器

**本版不再分发任何第三方模组、模组资源包、加载器或其安装器。** 用户主动下载时，原始 ZIP 来自第三方原始发布服务。站内获取的项目仅提供网页入口。游匣不提供镜像，不代理登录，不代用户接受任何额外条款。联机包内可附作者页和工坊项目页，里面没有第三方程序。

[逐项来源与校验记录](docs/MOD_SOURCES.md)列出目录版本、作者或发布平台、项目链接、ZIP 摘要和已发现的许可说明。没有找到整包许可的项目没有被当作可再分发文件。站内下载和再分发是不同的授权问题，参见 [Nexus Mods 文件规则](https://help.nexusmods.com/article/28-file-submission-guidelines)。

|核对对象|核对情况和本版处理|
|---|---|
|PEAK 的 PeakSuite 1.1.9|[原始发布包](https://thunderstore.io/c/peak/p/RayShadow/PeakSuite/)附 MIT 文本。仅链接作者原版，不提供定制二进制文件。|
|R.E.P.O. 的 RepoStatsUI 2.9.3、No Swap Drop 1.0.0、Valuable Inspector 1.1.1|前两项的检查包中未确认整包再分发许可，后一项附 MIT 文本。均从对应发布页获取。|
|MoreHead 1.4.6|[代码和美术资源](https://thunderstore.io/c/repo/p/YMC_MHZ/MoreHead/)有不同的许可说明。不能仅按代码许可处理内含的模型和材质。|
|BepInEx 和 UnityDoorstop|[BepInEx 5.4.23.6](https://github.com/BepInEx/BepInEx/blob/v5.4.23.6/LICENSE)采用 MIT。[UnityDoorstop 4.6.0](https://github.com/NeighTools/UnityDoorstop/blob/v4.6.0/LICENSE)附 LGPL 2.1 文本。各游戏打包版可能含其他组件，游匣不复制这些整合包。|
|星露谷物语的 SMAPI、UI Info Suite 2、Destroyable Bushes|[SMAPI 的上游许可](https://github.com/Pathoschild/SMAPI/blob/develop/LICENSE.txt)为 LGPL v3。其安装器及其他模组分别核对。UI Info Suite 2 中的音效许可不能代表整个模组的授权。只从作者发布页获取。|
|其他星露谷物语模组|Generic Mod Config Menu、Convenient Inventory、Mini Bars、Skull Cavern Elevator、Configurable Junimo Kart、Skip Fishing Minigame 仅保留 Nexus Mods 项目页。其他未核实整包许可的文件没有纳入发布内容。|

SHA-256 校验可以发现文件和目录记录的差异，不能保证程序无害、无冲突或获得了商业使用权。未来如要内置第三方二进制文件或为其制作商业推广材料，应单独确认适用的代码、素材和分发条款。

## Windows 运行时

Windows ZIP 和 EXE 都包含 `licenses` 目录，实际构建版本见 `runtime.json`。标准解释器来自 [Python Software Foundation](https://www.python.org/downloads/windows/)。运行环境按 [Python 许可](https://docs.python.org/3.15/license.html)及各随附条款提供。打包工具为 [PyInstaller](https://pyinstaller.org/en/stable/license.html)，适用其引导程序例外条款。对应原文在发布包的 `Python.txt` 与 `PyInstaller.txt`。

运行时涉及 [OpenSSL](https://github.com/openssl/openssl/blob/openssl-3.5.9/LICENSE.txt)、[libffi](https://github.com/libffi/libffi/blob/v3.4.4/LICENSE)、[Expat](https://github.com/python/cpython/blob/v3.15.0/Modules/expat/COPYING)、[mpdecimal](https://github.com/python/cpython-source-deps/blob/mpdecimal-4.0.0/COPYRIGHT.txt)、[liblzma](https://github.com/tukaani-project/xz/blob/v5.8.1/COPYING)、[bzip2](https://github.com/python/cpython-source-deps/blob/bzip2-1.0.8/LICENSE) 和 [zlib-ng](https://github.com/zlib-ng/zlib-ng/blob/2.2.4/LICENSE.md) 等组件。相应许可见 `licenses` 和 Python 的随附声明。OpenSSL 由 OpenSSL Project 开发。Microsoft Windows 和随解释器分发的 Microsoft 运行时组件遵循其各自条款。
