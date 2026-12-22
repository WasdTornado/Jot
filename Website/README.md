# Jot 随记官网

首页使用 `home.html`、`experience/scene.js` 及同目录样式和动效。下载页和更新记录共用 `nav.html` 与 `jot.js`。三页沿用相同的字标、平台选择和深浅外观，默认深色。静态文案集中在 `english.json`，动态演示文案使用 `experience/language.js` 的双语函数，编辑器由 `demo-en.json` 翻译。

从仓库根目录构建，用同源 HTTP 服务访问。历史稿 `index.html` 和 `explore/orbit.html` 不作为构建入口。

```sh
JOT_ANALYTICS_URL='' node scripts/build-site.mjs
python3 -m http.server 55320 --bind 127.0.0.1 --directory dist/site
```

打开 http://127.0.0.1:55320/ 或 http://127.0.0.1:55320/en.html 。安装说明分别为 `download.html` 和 `download-en.html`。更新记录由 `changelog.html` 生成，英文页为 `changelog-en.html`。构建只生成本地文件。预览时如需关闭下载统计，构建前设置环境变量 `JOT_ANALYTICS_URL=''`。

首页默认按系统展示 Mac 菜单栏或 Windows 托盘与贴边圆点。可加 `?platform=mac` 或 `?platform=windows` 指定入口。切换桌面不重载编辑器。功能区、快捷键、常见问题和安装说明跟随平台。Mac 小组件可勾选待办，Windows 贴边圆点可预览并打开首页试写中的对应页。首次进入会自动演示，书写、点选或按 Esc 可以停止，系统开启减少动态效果时仅手动播放。默认构建沿用当前公开更新源，Windows 下载入口指向已发布的 MSI。双端预览构建见下文。

## 桌面体验和试写

首屏演示、第二屏桌面和纸张主题可从 `#journey`、`#demo`、`#themes` 进入。桌面宽度超过 780 像素时，`experience/motion.js` 在切换布局前取得首屏便签的位置，目标来自 `placement.js` 管理的实际落点。过渡期间禁止吸附动画和悬浮条回调改写便签位移。画板停留距离由 CSS 的 --hold 控制，桌面为视口高度的 25%（160–320 像素），窄屏为 12%（80–120 像素）。这段距离不参与转场，点击「继续探索」可直接跳到下一屏。手机沿用纵向布局。桌面支持 `?frame=off` 隐藏机身。

试写使用应用的 Tiptap 编辑器和网页内存存储。首页、第二屏、对话场景里手动打开的便签和主题区共享内容。自动播放的故事使用独立样例。站内跳转前会在本标签页的 `sessionStorage` 临时记录试写、归档和纸张。返回同语言首页时读取并移除，超过 30 分钟不恢复。刷新、重置或切换语言会清空试写、历史与归档并加载当前语言的七页样例。Markdown 导出会下载真实文件。网页不会读写桌面应用的便签，置顶仅作用于演示桌面。

默认构建根据 Website/appcast.xml 选择同版的 Windows 清单和 SHA256SUMS.txt。0.3.1 的 windows.json 与固定 MSI 保留原样。新版使用 windows-v2.json 和版本目录，安装包链接指向官网。构建时对脚本、编辑器、样式和安装图片按内容生成版本参数。机身与壁纸的来源见 [素材说明](experience/screens/来源.txt)。

## 安装流程

下载页的 `#installation` 和 `#windows-installation` 分别指向 Mac 与 Windows 安装指南。步骤文字、截图与示意画面在 `download.html`，切换逻辑在 `install-guide.js`。系统启用减少动态效果时，各步显示静态图。Mac 安装窗口来自 0.3.1 候选包。修改 DMG 布局后，应重新挂载和截取窗口，核对拖拽动画起止点。Windows 的下载页、文件夹和配置窗口按 0.3.1 实机流程重绘，只取用安装器图标。SmartScreen 是条件示意，点「更多信息」后先核对官方来源和 SHA-256。未出现提示时可直接选择第 3 步。切勿将含账号、文件列表或个人目录的整屏截图加入网站。

## 历史链接

旧的 `design/index.html` 保留独立访问，首页和导航已统一指向第二屏的实际试写。更新历史稿时请参照 [桌面设计稿](../docs/design/README.md) 重新生成两个编辑器。

## 生成双端候选站

在仓库根目录执行 `node scripts/build-site.mjs --candidate <双端合包目录>`。输入为[双端构建](../docs/preview-automation.md)生成的 result.json 中的 dual 目录。构建先核对两端版本、公钥签名、包长度和合并校验值，任何一项不符均停止。成功后输出独立的 `dist/site-版本-随机串` 目录，下载和校验链接使用同站相对地址，不改写公开更新源或普通预览站。

本地验收时设置 `JOT_ANALYTICS_URL=''`。正式站构建应按项目配置恢复下载统计。当前候选流程适用于未公证的 Mac 预览包和未签署 Authenticode 的 MSI。签名方式变化后应同步安装文案和验证。发布时保留历史下载地址，详见[双端上线记录](../docs/verification/2026-12-22-launch-031.md)。
