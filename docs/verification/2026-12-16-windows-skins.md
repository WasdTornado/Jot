# Windows 0.3.3 悬浮条皮肤与成环复验

本机为 Windows 11 x64，单屏 2880 × 1800，缩放 200%。使用 agent-desktop 在独立 QA 实例操作，正式客户端经托盘退出，升级后恢复后台运行。未在正式便签中输入测试数据。

- 使用 ego-browser 体验[圆环](../design/windows/rail-prototype.html)和[糖霜](../design/windows/donut-prototype.html)样稿。原生端使用 WPF 绘制，未将网页样稿、测试背景或采样工具打入安装包。
- 开发版通过 Windows 设置实际切换经典圆环、草莓糖霜和香草糖霜。向内移动 48 个物理像素后可见完整圆环。实测右侧上下移动、顶部吸附、左侧吸附，以及香草糖霜重启恢复。修复普通便签压住环边的间距后复查三款。
- 本机证据在 `dist/verification/0.3.3/`。skins.png 为三款实际窗口截图拼接，curl24.png 为离边 24 个逻辑像素的画面，upgrade-skins.png 为升级后设置。
- 从 0.3.2 升级，MSI 返回 0，程序版本为 0.3.3。核对安装目录与发布目录的 Jot.dll、editor.js、windows.css 和 defaults.json 哈希一致。用旧版隔离实例 snap032 验证默认选中经典圆环，选择草莓糖霜后正常退出再重启，从左侧拖出确认为草莓糖霜。便签皮肤仍为 default，原测试正文「纪录」保留。
- TypeScript 检查通过，Web 118 项、原生 53 项、Analytics 4 项通过，Release 构建零警告零错误。回弹时间线由逻辑检查覆盖，未逐帧测量系统合成结果。未实测混合 DPI、多屏、系统关闭动画及 macOS。
- 安装包未签名，SHA-256 为 `a95d21e34cc3fc5dad4dc34add60fd7fa0b6c006f9b9a629ac13e4dce8e40548`。
