# Jot 桌面便签设计稿

[打开交互稿](index.html) · [尺寸、交互与 Windows 验收](UI-PARITY.md) · Mac 设计基准 `75fc3e7` · Windows 0.4.7

双击 `docs/design/index.html` 打开画板，页头可切换 Mac 与 Windows。切换平台时保留共有场景，专属场景回到七页便签。内存样例会重置。也可以直接打开 [Windows 画板](index.html?platform=windows) 或查看 [Windows 场景与实机对照](windows/README.md)。GitHub 文件页只展示源码。无需启动服务、安装依赖或运行 Mac 客户端。请保留仓库的相对目录，纸张和字体使用 [Web/assets](../../Web/assets)，应用图标使用 [jot.svg](../../Website/assets/jot.svg)。

## 怎么对照

1. 浏览器缩放设为 100%。左侧选场景，中间直接操作，右侧查看尺寸、纸样和当前颜色。切到 360、420、480，分别检查最窄、紧凑和常规布局。
2. 第三页「日常」有标题、正文和三条待办，第五页「草稿」为空。试试图钉左侧的吸顶与悬浮切换，再到「历史与归档」预览、恢复或删除示例「第一次出海」。搜索「海」切换到「已归档」也能找到它。试写只保存在本页内存中，「重置样例」恢复初始状态。
3. 在「贴边圆点」点击「演示下滑」，或沿画板右侧逐个滑过圆点。点击纸角进入同一份便签，点左上角 × 回到贴边状态。

| 场景 | 对照范围 |
| --- | --- |
| 01–09 便签界面 | 七页便签、纸张主题、文字格式、搜索、设置、快捷键、历史与归档、使用引导、极简折叠。 |
| 10–11 数据与更新 | 两端都有备份与恢复、应用内更新。备份使用内存样例。Mac 展示 Sparkle 检查入口，Windows 另有离线下载与安装确认示意。 |
| 12–13 Mac 专属 | [菜单栏预览](index.html#menu)、[桌面小组件](index.html#widget)。 |
| 12–13 Windows 专属 | [贴边圆点](index.html?platform=windows#edge)、[系统托盘](index.html?platform=windows#systray)。详见 [Windows 场景](windows/README.md)。 |

![左为 Mac，右为 Windows](platform-menu.png)

画板外的导航、标注和主题样片只用于对照。画板内可模拟拖动、切页和勾选待办。系统级置顶、焦点切换、快捷键注册、文件读写、更新及小组件安装需要在客户端验证。演示数据均为虚构内容。

## 同步设计稿

Mac 界面以 feature/core-notes 的 5686e4c 为参考。两个视图从共享 Web 入口和同一份内存样例构建。Mac 使用菜单栏预览与小组件，Windows 单独注入托盘、贴边条和快捷键等平台配置。按场景标识维护分组，避免按顺序插删导致平台入口混用。

只在客户端界面变化后重建。在仓库根目录运行以下命令，已有匹配锁文件的依赖时可跳过第一行。

```sh
npm ci --prefix Web
node docs/design/source/build.mjs
node docs/design/source/build.mjs --windows
node --check docs/design/board.js
node --check docs/design/windows/board.js
```

[构建脚本](source/build.mjs) 将客户端 HTML、CSS、TypeScript 与 [内存模拟接口](source/editor.ts) 及[官网共用的摘要生成逻辑](../../Website/demo-store.ts) 打包为离线页面使用的 [editor.js](generated/editor.js)，同时生成 [第三方许可](generated/ThirdPartyLicenses.txt)。字体许可见 [OFL.txt](../../Web/assets/fonts/OFL.txt)。生成文件仅由设计稿引用，不接入产品构建。

更新时同步核对 [画板场景](board.js)、[界面规范](UI-PARITY.md) 和页头基准提交号。用干净的仓库副本离线打开一次，确认字体和插画随仓库交付。
