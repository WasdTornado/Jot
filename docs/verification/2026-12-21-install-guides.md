# Jot 0.3.1 菜单栏与安装引导复验

本轮从 `release/0.3.1` 的 `44132ee` 加工作区改动构建。保留[上一轮双端候选](2026-12-21-dual-031.md)，新版单端产物为 `dist/mac-0.3.1-L9dvym`，离线合包为 `dist/dual-0.3.1-nqTTYs`。Mac 仍为 Build 9。未更换已安装应用，未上传或切换公开更新源，未进行 Apple 公证或 Windows Authenticode 签名。

## 便签定位

macOS 26.7.3 单屏 1470 × 956，保留两份用户应用。通过 agent-desktop 启动独立标识、独立数据目录、无小组件和统计的 QA 副本，仅使用合成页名。Thaw 运行，图标处于屏幕外，横坐标 −4571。冷启动观察到窗口，焦点归还后窗口收起。再点「打开便签」读到已聚焦的可见窗口，左上角为 (982, 41)，尺寸 480 × 478，距可用区域右侧和顶部均为 8 点。置顶后失焦窗口保留。测试副本已正常退出。

原生测试向真实 WindowController 提供空定位信息，后台启动不弹窗。主动打开等待约 0.3 秒后在鼠标屏幕右上角显示，隐藏尖角，不持久化为浮窗。依次恢复图标坐标、水平移动 45 点、关闭再打开，检查尖角和窗口居中。旧实现无法通过主动打开断言。没有改动 Thaw 或用户快捷键，未实测 Thaw 展开、正式身份单实例热键或外接显示器。

## 安装包与网站

- 打包脚本首次运行会用 Python 3 和 pip 把 [固定版本与哈希](../../scripts/dmg-requirements.txt) 对应的依赖放入项目的 `.build`。双分辨率[背景](../../Assets/Installer/background.svg)与 [Finder 布局](../../scripts/dmg-layout.py)写入映像。macOS 26 上保留背景别名，移除会令窗口变白的 pBBk 项。窗口 620 × 390，图标 128 点。
- 将合包 DMG 只读挂载。非隐藏项目只有 Jot.app 和指向 /Applications 的 Applications，已移除安装说明文本。使用 agent-desktop 抓取 [Finder 窗口](../../Website/assets/install/dmg.png)，与网站图片逐字节一致。状态栏开启时文件名完整。启用显示隐藏文件的 Finder 会将背景资源计入项目总数。
- 两个安装指南均可选择步骤、播放与停止。Mac 使用新版挂载画面、现有系统设置实拍和隔离实例的窗口实拍，拖拽和菜单栏位置由网页示意。Windows 根据 MSI、开始菜单快捷方式与 [Windows 实机回传](2026-12-21-windows-031-results.md)演示，未在 Mac 上执行 MSI。旧版公开下载仍指向 0.3.0，Windows 保留体验入口。
- 用 ego-browser 验证中英文、两端切换、深浅色、直接打开安装锚点、逐步选择与播放。320、390、850、900、1440 像素宽度无横向溢出，开启减少动态效果时关闭步骤动画。本次页面截图和演示动图在 `dist/verification-install/`。

## 构建验证

执行 `node scripts/release.mjs mac-preview`，类型检查、176 项 Web、4 项统计、61 项 Swift 和 19 项原生检查通过。补充平台来回切换的语言链接测试后，最终 Web 测试 177 项和发布检查 6 项均通过。`JOT_ANALYTICS_URL='' node scripts/build-site.mjs` 构建通过。

从 Windows 回传 ZIP 解出 MSI 和清单，执行 `node scripts/release.mjs assemble`。更新签名、DMG 完整性、合并摘要核验通过。挂载后主程序与小组件均含 x86_64 和 arm64，应用通过严格签名检查。

| 安装包 | SHA-256 |
| --- | --- |
| Jot-0.3.1-preview.dmg | `b9a8e9d2e67caea3016f4f36689d75baa5737a347a33bd6ad814f6664e81d743` |
| Jot-Windows-x64.msi | `59698f06b6110bb1f48ce32daa7136e92b729e75017d5f55c6ac3c47fe249682` |

## Mac 首次打开步骤补充复验

第二步采用用户提供的完整系统设置截图，清除原有红色箭头，保留按钮和分隔线。网页上的指针在「隐私与安全性」「安全性」「仍要打开」三个位置间移动并原位放大当前控件。整段播放中分别停留 3、3、4 秒。手动点选任一标记会停止自动切换。启用减少动态效果时，单独打开第二步后可手动选择位置。

网站重新构建成功，Web 测试共 179 项通过。ego-browser 检查中英文页面宽度 320、360、390、480、850、851、940、1120、1440 像素下的三个标记，未发现超出容器或与放大入口重叠。独立预览为 `dist/verification-install/mac-permission.gif`，完整预览为 `dist/verification-install/mac.gif`。此次仅修改站点和预览，未重新打包或上线。
