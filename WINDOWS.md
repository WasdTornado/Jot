# Jot for Windows 开发交接

分支 `feature/windows` 从 Jot 0.3.0 对应的 `main` 提交 `a7322bf` 开始。当前有可复用的编辑器、Mac 参考实现、已选定的圆点贴边交互和离线样稿。**Windows 原生宿主尚未实现，暂无可执行安装包。**

## 先看效果

打开 [圆点交互样稿](docs/design/windows/prototype.html)，或在仓库根目录用 PowerShell 运行以下命令。

```powershell
Start-Process .\docs\design\windows\prototype.html
```

点击“演示下滑”，也可以直接沿模拟桌面右侧七个圆点滑动，点击其中一个。切换慢放观察新旧纸角的交接。样稿内为虚构内容，刷新即重置。

![圆点贴边浮窗逐页预览](docs/design/windows/edge.gif)

## 在 Windows 上继续

先读 [开发约定](AGENTS.md)、[工作流](docs/agents/workflow.md)、[Windows 交互规格](.scratch/windows/spec.md) 和 [现有编辑与数据行为](docs/guide.zh-CN.md)。项目现有构建脚本依赖 Xcode 和 AppKit。Windows 需要单独的宿主和构建入口。

装好 Git、Node.js 24.15+ 和 npm 后，在仓库根目录检查编辑器基线。

```powershell
git branch --show-current
node --version
npm.cmd ci --prefix Web
npm.cmd run typecheck --prefix Web
npm.cmd test --prefix Web -- tests/bridge.test.ts tests/workspace.test.ts tests/saveCoordinator.test.ts tests/editor.test.ts
```

以上命令用于编辑器依赖和回归检查。正式客户端应在离线状态加载打包后的本地编辑器。建议在 Windows 11 x64 上优先试用 C#、.NET 10 桌面 SDK 和 WebView2，先确认本机工具链和 WebView2 Runtime。技术栈为建议，尚未经过 Windows 验证。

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

## 已有验证

在 Mac 上使用仓库已有依赖执行 TypeScript 检查和上述四组测试，35 项通过。离线样稿中，悬停七页保持模拟邮件焦点，点选进入对应便签，关闭贴边后快捷键仍可用。尚需在 Windows 实测原生焦点、全局热键、托盘、组合输入、混合缩放、透明区鼠标穿透、落盘与恢复。
