<a href="https://wasdtornado.github.io/Jot/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/jot-zh-dark.png">
    <img src="docs/brand/jot-zh-light.png" width="100%" alt="Jot 随记，一念闪，随手记。Mac 菜单栏下展开七页便签，正在显示今天的待办。">
  </picture>
</a>

<p align="center">
  <a href="https://wasdtornado.github.io/Jot/"><strong>在线试写</strong></a> &nbsp; · &nbsp;
  <a href="https://wasdtornado.github.io/Jot/download.html"><strong>下载与安装</strong></a> &nbsp; · &nbsp;
  <a href="README.md">English</a>
</p>

## Mac 与 Windows 上的七页便签

Mac 上按 **Control + Option + 空格**，Windows 上按 **Ctrl + Alt + J**。在当前应用旁记一句，再按一次就能继续手头的事。便签自动保存在这台电脑上。

- **七页各记各的。** 给彩色圆点起个名字，从购物清单切到文章草稿，再切回来，光标、滚动位置和撤销记录都还在。
- **把便签放在手边。** 拖住小窗顶部，拉到正在用的应用旁边，对着清单一项项勾选。点图钉左侧的按钮即可归位。Mac 可以悬停预览菜单栏便签，Windows 可以拖动屏幕边缘的七颗圆点。
- **只记得一句也能找到。** 一次搜遍七页或已归档便签，折叠的已完成任务也能找到。想整理成文档，可以把当前页导出为 Markdown。

在官网[试试十一种纸张主题](https://wasdtornado.github.io/Jot/#themes)。网页试写内容会在刷新或切换语言后清空。右键点击 Mac 菜单栏或 Windows 系统托盘的 Jot 图标，选择「检查更新」。

## 第一次使用

[Mac 预览版](https://wasdtornado.github.io/Jot/download.html?platform=mac)支持 **macOS 14 及以上**的 Apple 芯片和 Intel Mac。打开 DMG，把 Jot 拖进「应用程序」，双击启动后在顶部菜单栏找到它。

当前预览版未经 Apple 公证。如果 macOS 提示需要确认，请先核对 [SHA-256 校验值](https://wasdtornado.github.io/Jot/downloads/SHA256SUMS.txt)，再查看[图文安装说明](https://wasdtornado.github.io/Jot/download.html#installation)和[版本说明](https://wasdtornado.github.io/Jot/changelog.html)。

[Windows 安装说明](https://wasdtornado.github.io/Jot/download.html?platform=windows#windows-installation)适用于 x64 电脑。MSI 按当前用户安装，运行需要 WebView2。当前预览包未签署 Authenticode，请核对来源和 SHA-256。下载状态以官网为准。更多信息见 [Windows 指南](WINDOWS.md)。

### Mac 常用快捷键

| 操作 | 默认快捷键 |
| --- | --- |
| 呼出或收起小窗 | `⌃ ⌥ 空格` |
| 切换便签 | `⌘ 1` 至 `⌘ 7` |
| 新建待办 | 行首输入 `[]` 再按空格 |
| 切换当前待办完成状态 | `⌘ Enter` 或 `⌘ ⇧ Enter` |
| 在非待办块后新建正文 | `⌘ Enter` |
| 当前项内换行 | `⇧ Enter` |
| 嵌到上一项下 / 退回上一层 | `Tab` / `⇧ Tab` |
| 正文或一至三级标题 | `⌘ ⌥ 0` 或 `⌘ ⌥ 1` 至 `⌘ ⌥ 3` |
| 待办、无序列表、有序列表或代码块 | `⌘ ⌥ 4`、`⌘ ⌥ 5`、`⌘ ⌥ 6` 或 `⌘ ⌥ 8` |
| 选择文字格式 | 段落开头输入 `/` |
| 查找便签 | `⌘ F` |
| 导出当前页 | `⌘ ⇧ E` |

## 本机保存与恢复

无需账号，离线可用，暂不支持云同步。两端可用完整 JSON 备份手动迁移，恢复前请先备份目标电脑上的内容。每页最多保留最近 10 份历史快照，写满的页面可在页内右上角「归档并换页」收存（5 秒内可撤销）。通过右下角「··· → 历史与归档」可查看、恢复或删除归档与历史版本；在「设置」底部可导出和恢复保留七页正文、页名与已归档内容的完整 JSON 备份。Markdown 适合阅读与分享。

Windows 版不发送使用统计。Mac 正式构建固定开启使用统计，应用内没有关闭选项。体验版不发送统计。统计只发送随机安装标识、日期、版本和事件类型，正文、标题、搜索内容和文件路径留在本机。[统计说明](Analytics/README.md)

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
