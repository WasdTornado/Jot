<a href="https://wasdtornado.github.io/Jot/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/jot-zh-dark.png">
    <img src="docs/brand/jot-zh-light.png" width="100%" alt="Jot 随记，一念闪，随手记。Mac 菜单栏下展开七页便签，正在显示今天的待办。">
  </picture>
</a>

<p align="center">
  <a href="https://wasdtornado.github.io/Jot/"><strong>在线试写</strong></a> &nbsp; · &nbsp;
  <a href="https://wasdtornado.github.io/Jot/download.html"><strong>下载 Mac 版</strong></a> &nbsp; · &nbsp;
  <a href="README.md">English</a>
</p>

## 藏在 Mac 菜单栏里的七页便签

读到一句想留下的话，按 **Control + Option + 空格**，Jot 就在手边展开。写完再按一次，接着读下去。便签会自动保存在这台 Mac 上。

- **七页各记各的。** 给彩色圆点起个名字，从购物清单切到文章草稿，再切回来，光标、滚动位置和撤销记录都还在。
- **把便签放在手边。** 拖住小窗顶部，拉到正在用的应用旁边，对着清单一项项勾选。点右上角图钉左侧的四向箭头就能回到菜单栏。
- **只记得一句也能找到。** 一次搜遍七页或已归档便签，折叠的已完成任务也能找到。想整理成文档，可以把当前页导出为 Markdown。

在官网[试试十一种纸张主题](https://wasdtornado.github.io/Jot/#themes)。网页试写内容会在刷新或切换语言后清空。0.3.0 的应用和菜单栏都换上了手写 J 与荧光绿星光。老用户可以右键点击菜单栏图标，选择「检查更新」。

## 第一次使用

[免费下载 0.3.0 预览版](https://wasdtornado.github.io/Jot/download.html)，支持 **macOS 14 及以上**的 Apple 芯片和 Intel Mac。打开 DMG，把 Jot 拖进「应用程序」，双击启动后在顶部菜单栏找到它。

当前预览版未经 Apple 公证。如果 macOS 提示需要确认，请先核对 [SHA-256 校验值](https://wasdtornado.github.io/Jot/downloads/SHA256SUMS.txt)，再查看[图文安装说明](https://wasdtornado.github.io/Jot/download.html#installation)和[版本说明](https://github.com/WasdTornado/Jot/releases/tag/v0.3.0-preview)。

| 操作 | 默认快捷键 |
| --- | --- |
| 呼出或收起小窗 | `⌃ ⌥ 空格` |
| 切换便签 | `⌘ 1` 至 `⌘ 7` |
| 新建待办 | 行首输入 `[]` 再按空格 |
| 切换完成状态 | `⌘ ⇧ Enter` |
| 选择文字格式 | 段落开头输入 `/` |
| 查找便签 | `⌘ F` |
| 导出当前页 | `⌘ ⇧ E` |

## 本机保存与恢复

无需账号，离线可用，暂不支持云同步。每页最多保留最近 10 份历史快照，写满的页面可在页内右上角「归档并换页」收存（5 秒内可撤销）。通过右下角「··· → 历史与归档」可查看、恢复或删除归档与历史版本；在「设置」底部可导出和恢复保留七页正文、页名与已归档内容的完整 JSON 备份。Markdown 适合阅读与分享。

正式构建固定开启使用统计，应用内没有关闭选项。体验版不发送统计。统计只发送随机安装标识、日期、版本和事件类型，正文、标题、搜索内容和文件路径留在本机。[统计说明](Analytics/README.md)

[详细使用与恢复指南](docs/guide.zh-CN.md)

<details>
<summary>从源码构建应用和官网</summary>

准备 macOS 14 或更新版本、完整 Xcode 和 Node.js 24.15 或更新版本。在仓库根目录执行以下命令。

```sh
npm ci --prefix Web
npm ci --prefix Assets/AppIcon
node scripts/test.mjs
node scripts/build.mjs
node scripts/build-site.mjs
```

本地临时签名的应用位于 `dist/Build.noindex/Jot.app`，官网位于 `dist/site`，需通过 HTTP 服务预览。编辑器使用 [Tiptap](https://tiptap.dev/)，应用更新使用 [Sparkle](https://sparkle-project.org/)。构建产物含第三方许可说明。

[官网构建说明](Website/README.md) · [图标资源](Assets/AppIcon/README.md)

</details>
