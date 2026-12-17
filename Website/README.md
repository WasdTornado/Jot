# Jot 随记官网

官网沿用 V「灵感星光」的炭黑、奶白和荧光绿，默认深色，浏览器记住外观选择。导航来自 `nav.html`。构建时使用 `english.json` 和 `demo-en.json` 生成英文首页、安装说明、更新记录和试写界面。语言切换会重新载入页面并清空试写。

当前首页使用 `home.html`、`jot.css` 和 `jot.js`，下载与安装说明使用 `download.html`。从仓库根目录执行以下命令后，通过本地 HTTP 服务打开构建产物。历史稿 `index.html` 和 `explore/orbit.html` 不作为构建入口。

```sh
node scripts/build-site.mjs
python3 -m http.server 55320 --bind 127.0.0.1 --directory dist/site
```

打开 http://127.0.0.1:55320/ 或 http://127.0.0.1:55320/en.html 。安装说明分别为 `download.html` 和 `download-en.html`。更新记录由 `changelog.html` 生成，英文页为 `changelog-en.html`。构建只生成本地文件。预览时如需关闭下载统计，构建前设置环境变量 `JOT_ANALYTICS_URL=''`。

首页小窗和外观区共用应用的 Tiptap 编辑器、样式和字体。每处各用一个独立的内存存储，刷新会清空试写内容，Markdown 导出会下载真实文件。首屏演示吸顶与悬浮，窗口图标跟随模式切换。两处试写的折叠条都能勾选待办，桌面小组件与首屏同步，未完成项优先。页名行右侧可归档，历史与归档支持预览、删除和恢复。引导共四步。演示不会操作本机窗口或正式便签。置顶、登录启动、修改快捷键和更新仍需使用 Mac 应用。

首页下载版本来自 `Website/appcast.xml`，版本说明和公开安装包链接见下载页。下载点击统计由构建脚本按项目原有配置注入，不统计书写内容。浏览器通过内容哈希区分各版演示资源。
