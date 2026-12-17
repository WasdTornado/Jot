# Windows 0.4.0 跨平台功能验收

本次按 `feature/core-notes` 的 `45b3ca8` 对照 Windows 0.3.5。保留 Windows 端的托盘、独立贴边设置与三种悬浮条皮肤、Ctrl 键、原生拖动、毛玻璃和窗口边界。未同步 Mac 菜单栏悬停或 WidgetKit，也没有向远端提交或发布。

## 桌面与数据

Windows 11 x64，2880 × 1800，200% 缩放。通过 agent-desktop 操作独立的 sync040、fold040 和 upgrade040 实例。正式便签未用于测试，验收后已恢复安装版后台运行。

| 操作 | 结果 |
| --- | --- |
| 启动与设置 | 首次可见七步 Windows 引导，设置可重播。保留贴边开关和悬浮条皮肤。十一款纸样完整展开，选用远山水墨、月相手册。 |
| 单页归档 | 归档原页，打开归档列表预览并恢复，正文读回。安装版在两秒内撤销，重新启动后仍有撤销恢复的内容与月相纸样。 |
| 组合输入 | 逐键输入 jilu，系统拼音出现候选，空格选中「记录」。滑过日常页显示试读，移开后回到灵感页的原文和光标，隔离样本落盘一致。 |
| 极简折叠 | 点击折叠、双击空白处、拖动、点击圆点、展开均已验证。拖动后展开，窗口左上角移到 (980, 516)。海盐蓝调与月相手册两种背景下显示实际页名和 3 项未完成待办，已完成项不出现在摘要。 |
| 升级 | 在独立验收副本中将 HTTP 响应替换为本地清单和真实 MSI，使用 0.3.5 版本号触发新版更新代码。点击「检查更新」，确认下载、校验、保存、安装，Windows Installer 返回 0，0.4.0 自动后台启动。原 0.3.5 本身不含更新器。 |

浅色和深色实机截图并排放在本机 `dist/verification/0.4.0/fold.png`，裁掉窗口外的桌面区域。尺寸、布局、背景透明度、滚轮与收起时序按 Mac 源码核对。未取得同场景的 macOS 实机截图，不能据此断言字体、系统图标、阴影、动画完全相同。未实测多屏混合 DPI、其他 Windows 版本及 macOS 原生构建。

## 应用内更新

- 设置页和托盘均可手动检查。启动时检查需用户开启。正式客户端固定读取 `https://wasdtornado.github.io/Jot/windows.json`，从同站 `downloads/Jot-Windows-x64.msi` 获取安装包。测试实例默认不访问更新源。
- 先校验 ECDSA P-256 签名和版本，再验证安装包长度与 SHA-256。安装前等待保存成功，失败则保留窗口。独立助手等待进程退出后复核摘要并运行 Windows Installer。
- 本次本机生成了更新签名密钥。仓库只有公钥 `Windows/update-public.pem`。私钥文件 `%LOCALAPPDATA%\JotSigning\windows.p8.dpapi` 受当前 Windows 用户的 DPAPI 保护。保留原签名账号及密钥，换机前安排安全迁移。不要把私钥放入仓库、安装包或网站，换公钥会影响已有客户端验证后续更新。
- 用持有密钥的账号在最终 MSI 生成后运行 `./scripts/windows-update.ps1`，即可在 dist 得到 windows.json 和 SHA256SUMS.txt。若进行 Authenticode 签名，先签 MSI 再生成清单。站点部署顺序为安装包、清单。当前仅本地生成，尚未部署和验证线上下载。清单已签名，MSI 未做 Authenticode 签名。

## 检查与边界

TypeScript 通过，Web 148 项、Windows 核心 116 项、Analytics 4 项通过。覆盖搜索回车、忽略旧回执、编辑器重载、归档失败回滚、撤销和整套导入保留本机归档、签名篡改和安装包截断。修正了官网试用入口对已删除设置控件的引用。旧版 Mac 宿主按能力保留原有八款纸样和统计开关。

七页 JSON 备份 v1 不包含单页归档。归档位于 `%LOCALAPPDATA%\Jot\filed-pages`，整套恢复不会清除。跨设备迁移需另行保留归档目录。

安装版 Jot.dll、Jot.Update.exe、editor.js、index.html、defaults.json 与 ink.webp 的哈希和发布目录一致。MSI SHA-256 为 `c727a1c842243999d00c3dddf6271cb350592de7a7d8e1f6f14f142253fdffbd`。
