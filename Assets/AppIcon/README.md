# Jot 图标 V「灵感星光」

应用图标在炭黑底板上绘制奶白手写 J 和荧光绿四角星。官网导航、下载区和 favicon 使用同一份原稿。

- 彩色矢量源文件为 `Jot.svg`，透明画布为 1024 × 1024。
- 首次使用 `npm ci --prefix Assets/AppIcon` 安装锁定的渲染依赖。从项目根目录执行 `node Assets/AppIcon/render.mjs` 生成 `Jot.png` 和 `preview-256.png`，并同步官网 SVG 与 PNG。
- `node scripts/build.mjs` 通过 `scripts/build-icons.mjs` 渲染 16–1024 px 的图标并用 iconutil 生成 `JotSpark.icns`。
- 菜单栏通过 `Native/App/StatusIcon.swift` 读取应用包中的多分辨率 ICNS，以 18 pt 原彩显示。深浅模式都保留黑色底板、奶白 J 与荧光星。官网的模拟菜单栏和浏览器标签页共用 `Website/assets/jot.svg`。
- `menu-18.png`、`menu-36.png` 和 `menu-preview.png` 由原生图标离屏渲染，分别对应 1×、2× 和放大参考。
