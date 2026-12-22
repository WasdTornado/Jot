# Jot 官网下载版签名说明

适用于官网提供 DMG 和 MSI 的发行方式。以下步骤供具备相应证书和账号的发行人员操作。当前 [0.3.1 候选包](verification/2026-12-21-dual-031.md) 尚未完成这些步骤。

## macOS

1. 加入 [Apple Developer Program](https://developer.apple.com/programs/whats-included/)，标准年费 99 美元或当地等值金额。先确认是否已有可用团队。由账户持有人在 Xcode 或开发者网站申请 [Developer ID Application](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/) 证书，在构建机钥匙串确认对应私钥可用。核对团队、主应用、组件及共享组，保留原 Sparkle 更新密钥。
2. 用 `security find-identity -v -p codesigning` 确认签名身份。运行 `xcrun notarytool store-credentials "jot-notary"` 按提示将公证凭据存入钥匙串。账号凭据、证书私钥和更新密钥不得提交到仓库。
3. 在已准备好依赖和 Xcode 的干净目录，按下方示例设置本次构建环境。将两个签名占位值改为同一团队的真实信息。最后一条命令会将构建产物提交给 Apple 公证，须在获准提交后执行。

```sh
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
export JOTLET_SIGN_IDENTITY='Developer ID Application: 签名主体 (团队ID)'
export JOT_WIDGET_TEAM='团队ID'
export JOTLET_NOTARY_PROFILE='jot-notary'
export JOTLET_UNIVERSAL=1
export JOTLET_UPDATE_DOWNLOAD_URL='https://wasdtornado.github.io/Jot/downloads/'
node scripts/test.mjs &&
node scripts/build.mjs &&
node scripts/package-dmg.mjs --isolated --sign-updates
```

4. [构建脚本](../scripts/build.mjs) 对组件、Sparkle 和主程序签名并启用强化运行时及时间戳。[打包脚本](../scripts/package-dmg.mjs) 先提交应用、附加票据，再生成并签名 DMG、提交公证、附加票据，最后生成更新源。核对两次公证结果均为 Accepted。如有拒绝，用 `xcrun notarytool log` 查看对应提交记录。
5. 用 `xcrun stapler validate` 分别验证最终 DMG 和映像内的 Jot.app，再对后者执行 `syspolicy_check distribution` 和 `spctl -a -t exec -vv`。用干净设备从浏览器实际下载并验证启动、旧版本更新和组件。正常首次打开确认可能仍会出现。

## Windows

1. 选择与签名主体、所在地区相符的受信代码签名服务。微软 [Artifact Signing 公共信任资格](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart) 目前未列入中国大陆，个人申请限美国或加拿大。大陆主体可先询问证书机构是否接受个人或企业申请、令牌或云签名要求和总价。[微软对比表](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options) 的 OV 参考价为每年 150 至 300 美元，具体以机构报价为准。
2. 在 Windows 构建机安装 Windows SDK 的 [SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool)，按服务商要求配置证书和时间戳服务。下例适用于证书已在当前用户证书存储中、由指纹选择的情况。云签名按服务商要求调用。签名时使用 SHA-256 和 RFC 3161 时间戳。

```powershell
signtool.exe sign /sha1 $env:JOT_CERT_THUMBPRINT /fd SHA256 /tr $env:JOT_TIMESTAMP_URL /td SHA256 $file
if ($LASTEXITCODE -ne 0) { throw "签名或时间戳失败" }
signtool.exe verify /pa /v $file
if ($LASTEXITCODE -ne 0) { throw "签名验证失败" }
```

3. 在 [windows.ps1](../scripts/windows.ps1) 的 dotnet publish 完成后、WiX 打包前，依次将 `$file` 指向发布目录中的 Jot.exe、Jot.Update.exe 及其他自有可执行组件，逐个签名和验证。保留第三方原有签名。WiX 打包完成后再签名并验证 `dist/Jot-Windows-x64.msi`。
4. 现有脚本未接入上述 Authenticode 步骤。需要在 [windows-release.ps1](../scripts/windows-release.ps1) 调用 [windows-update.ps1](../scripts/windows-update.ps1) 之前完成 MSI 签名。随后重新生成更新清单、SHA-256、交接 ZIP 和双端合包。若先生成清单再签名，安装包字节会变化，旧清单会失效。
5. 在干净 Windows 用户下通过浏览器下载，核对发布者、签名链、安装和升级。[SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) 还会评估应用和发布者信誉，新签的包可能仍有提示。

两端最终安装包生成后再核对官网地址、摘要、Sparkle 和 Windows 更新签名。公证、系统签名与客户端更新验签分别记录。
