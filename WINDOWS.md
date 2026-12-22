# Jot for Windows 开发交接

双端构建和发布请看[Mac 发起双端预览构建](docs/preview-automation.md)。GitHub Windows 构建机生成 MSI 和 build.json，Mac 签署更新清单。Windows 本机验收可双击 `scripts/package-windows.cmd`，无需个人签名密钥。

0.3.1 用户首次更新请导出完整备份，正常退出应用，用同一个 Windows 账号从官网下载并覆盖安装更高版本。后续可在应用内检查更新。[0.3.1 交接清单](docs/verification/2026-12-21-windows-031.md)仅记录当时的打包流程。

## 内部开发记录

分支 `feature/windows` 从 Jot 0.3.0 对应的 `main` 提交 `a7322bf` 开始。现有 C#、WPF 和 WebView2 的 Windows x64 本地预览版。参考[实施计划](.scratch/windows/plan.md)和[验收记录](docs/verification/2026-12-16-windows.md)。

## 安装与使用

Windows 0.4.7 修复退出时漏存最后输入、恢复备份后试读和撤销残留、缺页或丢失页名时仍能导出备份、设置排队回写旧状态和后台启动首次唤起失败。见 [代码审查与实机验收](docs/verification/2026-12-17-windows-047.md)。

Windows 0.4.6 修复主窗可见时贴边开关已勾选、圆点仍未出现的问题。开关开启后主窗和贴边浮窗可同时使用，置顶也不例外。纸角展开和回收期间暂时让位，全屏应用占用时隐藏。

Windows 0.4.5 对齐 Mac 分支 5686e4c。首次引导共四步，图钉左侧的窗口模式键在归位时显示小窗，自由移动时显示四向箭头。点按切换，拖动则移动窗口。见 [实机验收](docs/verification/2026-12-17-windows-045.md) 和 [交互稿](docs/design/index.html?platform=windows)。

Windows 0.4.4 托盘右键菜单移至图标上方，中心向右偏移 14 DIP，菜单与任务栏间隔 4 DIP。见 [位置验收](docs/verification/2026-12-17-windows-tray-position.md)。

Windows 0.4.3 优化极简折叠和展开，消除窗口接替时的透明空档。点圆点展开后，静止指针不会触发另一页的试读。见 [折叠切换验收](docs/verification/2026-12-17-windows-fold-motion.md)。

Windows 0.4.2 修复悬浮条快速连拖被打断的问题。回吸时可以重新抓住圆点，沿边微调到位后可直接再次拖动。见 [拖动验收](docs/verification/2026-12-17-windows-redrag.md)。

Windows 0.4.1 按 [跨平台设计规范](docs/design/UI-PARITY.md) 对齐 480 × 468 主窗、22 圆角和极简折叠。小手与顶栏留白可拖动，单击小手切换悬浮与归位。编辑时隐藏贴边条，收起后恢复。详见 [Windows 设计稿](docs/design/windows/README.md) 与 [对照验收](docs/verification/2026-12-17-windows-parity.md)。

Windows 0.4.0 同步 Mac 的底栏调色板、十一款便签纸张、页签试读、单页归档和极简折叠。首次使用有七步 Windows 引导，可在「设置」重播。详见 [0.4.0 验收记录](docs/verification/2026-12-17-windows-sync.md)。

- 滑过窗口顶部的圆点试读，移出还原，点击才切换。桌面贴边的单页纸角预览保持独立。
- 点左上角折叠按钮或双击顶部空白处，收为显示页名和待办数的小条。悬停查看摘要，可直接勾选最多三条可见待办，滚轮翻页，点圆点或右端展开。拖到新位置后展开进入自由移动。
- 点非空页页名行右侧的「归档并换页」。5 秒内可撤销，悬停提示会暂停倒计时。「··· → 历史与归档」支持搜索、预览、恢复和确认删除，另有「本页历史」。
- 「设置 → 数据与备份」导出七页正文、页名和归档。导入前会提示归档是保留（旧备份缺字段）、清空（空数组）还是替换（有记录）。有坏归档时仍可浏览其他记录，完整备份和恢复会停止。
- 原有归档目录为 %LOCALAPPDATA%\Jot\filed-pages。新版整套恢复成功后，七页与归档共用 current.json 指向的 sets 子目录。恢复前的数据另存在 workspace-backups。手工迁移请优先使用完整 JSON，复制数据目录时保留整个目录。
- 托盘和设置都能检查更新，「启动时检查更新」默认关闭。下载与安装分别确认。只有校验通过且成功保存后才退出安装。新版使用 windows-v2.json，原 windows.json 保留在 0.3.1。

Windows 0.3.5 支持左键点击托盘图标打开便签，再点一次收起。置顶和自由移动的便签也可以主动收起，重开时保留原模式和自由移动的位置。右键菜单的首项随窗口状态切换，旁边显示当前可用的全局快捷键。「贴边浮窗」的勾选与设置同步。详见 [0.3.5 托盘验收记录](docs/verification/2026-12-17-windows-tray.md)。

Windows 0.3.4 修复恢复保护、历史读取、圆环拖动、页名保存和快速追加快捷键冲突。页名与设置一起写入 `settings.json`，并与当前便签目录关联。旧版和刚导入的整套便签仍可读取各自的 `page-names.json`。如果存在恢复记录但 `current.json` 丢失，Jot 会保留数据并提示停止启动，避免误写旧目录。请先保留整个数据目录，再从同一份备份找回对应的指针文件。详见 [0.3.4 验收记录](docs/verification/2026-12-16-windows-repairs.md)。

Windows 0.3.3 支持在「··· → 设置 → 显示 → 悬浮条皮肤」选择经典圆环（默认）、草莓糖霜或香草糖霜。按住任一圆点向屏幕内拖约 24 个逻辑像素，条带卷成环。松手后向最近的左、右或上沿展开，贴边轻弹。沿边微调保持直条，顶部横排，两侧竖排。详见 [0.3.3 复验](docs/verification/2026-12-16-windows-skins.md)。

普通便签随它移动，再点当前圆点收起。拖动便签标题栏进入自由移动后，窗口独立定位，点击左上角模式按钮可放回。拖动边角调整大小，重启保留尺寸和停靠位置。

「··· → 设置 → 贴边浮窗」和托盘开关同步。Windows 11 开启系统透明效果并关闭「减少透明效果」可显示沿窗口圆角裁剪的毛玻璃。系统无法裁剪时使用实色纸底。详见 [0.3.2 复验](docs/verification/2026-12-16-windows-snap.md)。

在已安装 WebView2 Evergreen Runtime 的 Windows 11 x64 上双击本地构建的 `dist/Jot-Windows-x64.msi`。安装包未签名，包含 .NET 桌面运行时、编辑器、字体和许可文件。按当前用户安装，在开始菜单搜索 Jot 启动。应用不依赖 Node 或开发服务器，无需账号。通过系统已安装应用卸载，便签数据保留。

首次进入第三页「日常」。Ctrl+Alt+J 呼出或收起，Ctrl+1–7 切页，Ctrl+F 搜索，Ctrl+S 保存，Ctrl+Shift+E 导出。点击键盘图标可改键。Esc 先取消输入法或返回上级，Alt+F4 收起。拖动顶部空白处自由移动并置顶，点右上角四向箭头归位。托盘左键切换便签显示，右键可开关贴边浮窗、进设置或退出。贴边默认开，悬停只显示一张纸角。点页名可改名，「···」里可查看历史、导出当前页 Markdown 或进入设置备份整套便签。

数据位于 `%LOCALAPPDATA%\Jot`。初始目录为 `notes`，整套恢复后由 `current.json` 指向 `sets` 下当前目录。历史在当前目录的 `backups` 下，整套恢复前副本在 `workspace-backups`。建议通过界面迁移 JSON。遇到写入失败，保留窗口，先导出当前页，解除占用后重试保存。

## 从源码构建和验收

使用 PowerShell 7、Node.js 24.15+、npm 和 .NET 10 SDK。在项目根目录执行以下命令。首次构建需要联网还原包，打包脚本将 WiX 安装到仓库的 `.build/tools`。本机若用了独立 SDK，可先把 `$env:LOCALAPPDATA\JotTools\dotnet` 加入当前终端 PATH。

```powershell
npm.cmd ci --prefix Web
npm.cmd run typecheck --prefix Web
npm.cmd test --prefix Web
dotnet run --project Windows/Tests -c Release
./scripts/windows.ps1 -Package
Get-FileHash ./dist/Jot-Windows-x64.msi
```

省略 `-Package` 只生成 `.build/publish`。更新助手由 Windows 自带的 .NET Framework 4.x 编译器构建。普通构建只需要仓库中的更新公钥。清单签名和站点布局见[更新说明](docs/preview-automation.md)。

安装 MSI 后使用隔离实例验收，命令如下。名称使用小写字母开头，仅限小写字母、数字和连字符。验收数据位于 `%LOCALAPPDATA%\JotQA\smoke`。测试结束从托盘正常退出。

```powershell
& "$env:LOCALAPPDATA\Programs\Jot\Jot.exe" --qa smoke
```

## 先看效果

打开 [圆点交互样稿](docs/design/windows/prototype.html)，或在仓库根目录用 PowerShell 运行以下命令。

```powershell
Start-Process .\docs\design\windows\prototype.html
```

点击“演示下滑”，也可以直接沿模拟桌面右侧七个圆点滑动，点击其中一个。切换慢放观察新旧纸角的交接。样稿内为虚构内容，刷新即重置。

![圆点贴边浮窗逐页预览](docs/design/windows/edge.gif)

## 最初的迁移交接与基线

先读 [开发约定](AGENTS.md)、[工作流](docs/agents/workflow.md)、[Windows 交互规格](.scratch/windows/spec.md) 和 [现有编辑与数据行为](docs/guide.zh-CN.md)。项目现有构建脚本依赖 Xcode 和 AppKit。Windows 需要单独的宿主和构建入口。

装好 Git、Node.js 24.15+ 和 npm 后，在仓库根目录检查编辑器基线。

```powershell
git branch --show-current
node --version
npm.cmd ci --prefix Web
npm.cmd run typecheck --prefix Web
npm.cmd test --prefix Web -- tests/bridge.test.ts tests/workspace.test.ts tests/saveCoordinator.test.ts tests/editor.test.ts
```

以下为迁移前的路线与 Mac 参考，Windows 现状见上方验收记录。

## 建议的首个可运行版本

1. 新增独立的 Windows 工程，先建立单实例、托盘、全局快捷键与可聚焦的小窗。使用隔离数据目录。首次打开直接进入第三页“日常”。
2. 用本地 WebView2 接入现有编辑器。先跑通输入、切页、保存确认、收起、重新打开和重启读回。验证真实中文输入法选词和失败保留。
3. 接入可关闭的右侧七色圆点。预览不激活窗口，点圆点或纸角才激活编辑器。普通模式失焦收起，拖出或置顶后保留。为原生窗口增加单独的构建、运行、测试说明。
4. 逐步补齐搜索、待办、主题、历史、备份与导出，记录与 Mac 的差异。迁移使用隔离样本，保留原始文件。

| 需要复用的部分 | 仓库位置与注意事项 |
| --- | --- |
| 编辑器 | [Web/src/editor.ts](Web/src/editor.ts)、[Web/src/workspace.ts](Web/src/workspace.ts)、[Web/src/pages.ts](Web/src/pages.ts) 负责 Tiptap、七页状态与页序。不要移植演示用的简化输入框。 |
| 双向消息 | [Web/src/bridge.ts](Web/src/bridge.ts)、[Web/src/main.ts](Web/src/main.ts)、[Native/App/EditorBridge.swift](Native/App/EditorBridge.swift)。当前发送依赖 `window.webkit`，应隔离为平台适配，Windows 使用 WebView2 消息通道，限制可信本地来源。 |
| 保存 | [Web/src/saveCoordinator.ts](Web/src/saveCoordinator.ts)、[Native/Core/NoteRepository.swift](Native/Core/NoteRepository.swift)、[Native/Core/WorkspaceArchive.swift](Native/Core/WorkspaceArchive.swift)。按 `requestID` 对应响应，写盘成功后才确认版本。 |
| 界面 | [Web/index.html](Web/index.html)、[Web/src/style.css](Web/src/style.css)、[Web/src/appearance.css](Web/src/appearance.css)、[Web/src/shortcuts.ts](Web/src/shortcuts.ts)。适配 Windows 修改键、热键、关闭位置和菜单文案，保留 Mac 的交互。 |
| 资源 | [Assets/AppIcon](Assets/AppIcon)、[Web/assets](Web/assets)、[scripts/build.mjs](scripts/build.mjs)。参考编辑器打包和依赖许可收集部分，单独生成 Windows 图标及包。 |

## 迁移前验证

在 Mac 上使用仓库已有依赖执行 TypeScript 检查和上述四组测试，35 项通过。离线样稿中，悬停七页保持模拟邮件焦点，点选进入对应便签，关闭贴边后快捷键仍可用。尚需在 Windows 实测原生焦点、全局热键、托盘、组合输入、混合缩放、透明区鼠标穿透、落盘与恢复。
