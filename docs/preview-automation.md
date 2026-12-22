# 在 Mac 上准备 Jot 双端预览版

面向维护者。Windows 的编译、测试和 MSI 打包交给 GitHub 托管的 Windows 主机。更新清单在原构建 Mac 的钥匙串中签名。Windows 机器只在首次过渡签名时需要使用，安装体验、系统缩放和托盘交互仍适合在 Windows 上实测。

## 每次打包

使用干净、可信的同一份源码。先运行 workflow-check，核对分支、提交、Node 24.15+ 和完整 Xcode。按原流程安装 Web、Assets/AppIcon 依赖。Mac 需要原 Sparkle 密钥、开发签名身份及 Jot Windows 更新签名 v2 钥匙串项。若有多张证书，显式选择 JOT_LOCAL_SIGN_IDENTITY 和正确的 JOT_WIDGET_TEAM。

正式准备新版时，统一 Mac 版本及递增 Build、Windows 项目和 MSI 版本、应用清单、官网更新记录，在 Website/releases 补齐同版本的 .html 与 .md。仅测试自动化时可以保留已有版本，公开切换会拒绝相同或更低版本。

在已授权推送构建分支、GitHub CLI 已登录并可读取仓库 Actions 的 Mac 上运行以下命令。

~~~sh
workflow-check --run node scripts/preview.mjs --start
~~~

脚本会推送当前提交到 build/windows/完整提交号，复用对应构建，按仓库、事件、分支、工作流、提交和状态核实任务。等待有上限。构建失败或附件过期时先检查对应任务，按需重新运行，避免创建重复发布。GitHub 保存 MSI 和 build.json 七天。工作流没有更新私钥或发布写权限。

### 通过 Codex 的 GitHub 连接器取包

没有本机 gh 登录时，可由 Codex 查询当前提交的 Windows MSI 工作流。仅在获得推送许可后才推送构建分支。测试分支 automation/windows-preview 也触发此构建。核实任务成功、来源分支、工作流路径、完整提交号与附件名 jot-windows-x64-完整提交号。通过连接器下载当前任务的 ZIP，使用 Actions 元数据给出的 digest。不要用本地文件自己算出的值替代可信来源。对可信 ZIP 运行以下命令。

~~~sh
workflow-check --run node scripts/preview.mjs --zip "$ARTIFACT" --sha256 "$ARTIFACT_DIGEST"
~~~

两种入口都会把服务端压缩包摘要、MSI 摘要、版本和源码提交与本地对应。核对 v2 公钥后，用钥匙串签署 Windows 清单并按客户端算法验签。默认执行 Mac 全套测试、通用包打包、扩展签名团队核对、双端合包和关闭下载统计的独立官网构建。输出 dist/preview-版本-随机串/result.json，里面记录本机路径，勿提交。仅重试时可加 --mac 指向已确认同一提交的独立 Mac 打包目录，此参数只核对包版本、摘要和更新签名，跳过 Mac 重建。

Apple Development、Sparkle、Windows 更新清单签名、Authenticode 与公证分别核对。Mac 更新签名和 Windows 清单签名并不消除操作系统的安装风险提示。

## 保留现有 Windows 用户的升级路径

旧版 0.3.1 只认 Windows/update-public.pem 和固定 windows.json。第一次正式升级须由原 Windows 构建账号使用原 DPAPI 密钥签署同一份新版 MSI。将本次 result.json 中 win 目录里的 MSI 及其已核对 SHA-256 交给原账号，在对应版本源码根目录执行下面一条命令。不要重建 MSI 或运行 -Initialize。

~~~powershell
pwsh -NoProfile -File .\scripts\windows-update.ps1 -BridgeMsi "$MsiPath" -ExpectedSha256 "$VerifiedSha256"
~~~

取回同目录 legacy-windows.json。发布工具会校验旧公钥、版本、长度和实际 MSI。0.3.1 本身不能当作过渡版。首次切换会保留旧 MSI 副本，旧清单和固定安装包随整站一起切换。此后该旧入口永久指向过渡版，更新过的用户通过 windows-v2.json 获取 downloads/版本/Jot-Windows-x64.msi。多年未更新的旧用户可能需要更新两次。系统缓存更新有时间差，出现签名或摘要不一致应停止安装，刷新后再核对。

Mac 的更新密钥为钥匙串内的不可导出 P-256 私钥，仓库只包含 Windows/update-v2-public.pem。保留原 Mac 和可用钥匙串。更换构建机之前，先用尚可签名的旧环境发布信任新公钥的过渡版。密钥缺失时停止签名，不能生成同名新密钥继续发给旧用户。

## 切换和回退

使用 release/版本号 分支并核实 origin/gh-pages 已反映现网。先做本地演练。首次传入 --bridge，以后移除这个参数。命令输出的目录包含前一版 rollback.tar 和新站点，正式统计使用项目默认设置。

~~~sh
workflow-check --run node scripts/preview-pages.mjs --result "$RESULT" --bridge "$LEGACY_MANIFEST"
~~~

只有明确授权公开发布、核实原件和演练成功后，才可在同一命令末尾加 --publish。该操作推送不可变版本下载地址，回读成功后提交源码清单并同时推送版本分支与预览标签。标签任务根据版本创建 GitHub 预览版。Release 三份附件逐字节回读通过后切换 gh-pages，再验收公网清单、安装包及双语页面。测试分支不能执行真实发布。

任何阶段失败先查远端提交、标签、Actions 任务及已经发布的附件，保留本地输出。预置后尚未切换时，旧清单继续有效。标签已创建时先检查原任务，避免重复打标签。切换后需回退时，核实线上没有其他人的后续改动，在独立 gh-pages 工作区用预置提交的完整站点制作回退提交，保留已分发的历史文件。回读旧站点、两端清单和旧包。已升级的客户端需要更高版本修复，网站回退不降级客户端。
