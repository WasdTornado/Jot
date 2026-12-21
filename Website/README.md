# Jot 随记官网

官网沿用 V「灵感星光」的炭黑、奶白和荧光绿，默认深色，浏览器记住外观选择。导航来自 `nav.html`。构建时使用 `english.json` 和 `demo-en.json` 生成英文首页、安装说明、更新记录和试写界面。语言切换会重新载入页面并清空试写。

当前首页使用 `home.html`、`jot.css` 和 `jot.js`，下载与安装说明使用 `download.html`。从仓库根目录执行以下命令后，通过本地 HTTP 服务打开构建产物。历史稿 `index.html` 和 `explore/orbit.html` 不作为构建入口。

```sh
node scripts/build-site.mjs
python3 -m http.server 55320 --bind 127.0.0.1 --directory dist/site
```

打开 http://127.0.0.1:55320/ 或 http://127.0.0.1:55320/en.html 。安装说明分别为 `download.html` 和 `download-en.html`。更新记录由 `changelog.html` 生成，英文页为 `changelog-en.html`。构建只生成本地文件。预览时如需关闭下载统计，构建前设置环境变量 `JOT_ANALYTICS_URL=''`。

首页默认按系统展示 Mac 菜单栏或 Windows 托盘与贴边圆点。可加 `?platform=mac` 或 `?platform=windows` 指定入口。切换桌面不重载编辑器。功能区、快捷键、常见问题、安装说明和画板链接跟随平台。Mac 小组件可勾选待办，Windows 贴边圆点可预览并打开首页试写中的对应页。首次进入会自动演示，书写、点选或按 Esc 可以停止，系统开启减少动态效果时仅手动播放。Windows 安装包尚未发布，下载页保留体验入口。

首页小窗和外观区共用应用的 Tiptap 编辑器、样式和字体。每处各用一个独立的内存存储，刷新会清空试写内容，Markdown 导出会下载真实文件。首屏演示吸顶与悬浮，窗口图标跟随模式切换。两处试写的折叠条都能勾选待办，桌面小组件与首屏同步，未完成项优先。页名行右侧可归档，历史与归档支持预览、删除和恢复。引导共四步。演示不会操作本机窗口或正式便签。置顶、登录启动、修改快捷键和更新仍需使用桌面应用。

首页下载版本来自 `Website/appcast.xml`，版本说明和公开安装包链接见下载页。下载点击统计由构建脚本按项目原有配置注入，不统计书写内容。浏览器通过内容哈希区分各版演示资源。

## 安装流程

下载页的 `#installation` 和 `#windows-installation` 分别指向 Mac 与 Windows 安装指南。步骤文字、截图与示意画面在 `download.html`，切换逻辑在 `install-guide.js`。系统启用减少动态效果时，各步显示静态图。Mac 安装窗口来自 0.3.1 候选包。修改 DMG 布局后，应重新挂载和截取窗口，核对拖拽动画起止点。Windows 根据 MSI 与实机验收记录制作，界面均标为操作示意。

## 交互画板

导航和功能区都可打开 `design/index.html`。官网沿用 [桌面设计稿](../docs/design/README.md)，每端 13 个场景。可通过 `?platform=windows#edge` 直接打开贴边圆点，或用 `?platform=mac&view=design#widget` 查看小组件标注。画板当前为中文。操作体验和设计标注共用本页样例，切换平台、刷新或重置后会还原样例。系统窗口、更新和备份均为模拟。

官网构建只复制画板运行文件和依赖许可，按平台加载编辑器。客户端调整后，按设计稿说明重新生成两个编辑器再构建官网。画板在新标签页打开，首页试写和画板样例互相独立。
