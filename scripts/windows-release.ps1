#requires -Version 7.0
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or ![Environment]::Is64BitProcess) { throw '请用 Windows x64 上的 PowerShell 7 运行。' }
Set-Location -LiteralPath (Join-Path $PSScriptRoot '..')
$localSdk = Join-Path $env:LOCALAPPDATA 'JotTools\dotnet'
if (Test-Path "$localSdk\dotnet.exe") { $env:Path = "$localSdk;$env:Path" }
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
function Invoke-JotReleaseStep([string]$tool) {
    & $tool @args
    if ($LASTEXITCODE -ne 0) { throw "$tool 未通过，退出码 $LASTEXITCODE" }
}
Invoke-JotReleaseStep node scripts/release.mjs check
if (!(Test-Path -LiteralPath "$env:LOCALAPPDATA\JotSigning\windows.p8.dpapi" -PathType Leaf)) {
    throw '请切换到原 Windows 签名账号。请勿创建新密钥。'
}
Invoke-JotReleaseStep npm.cmd ci --prefix Web
Invoke-JotReleaseStep npm.cmd run typecheck --prefix Web
Invoke-JotReleaseStep npm.cmd test --prefix Web
Invoke-JotReleaseStep node --test Analytics/worker.test.mjs scripts/release.test.mjs
Invoke-JotReleaseStep dotnet run --project Windows/Tests -c Release
Invoke-JotReleaseStep node scripts/interop.mjs --windows fixtures/mac-backup.json
& ./scripts/windows.ps1 -Package
& ./scripts/windows-update.ps1
Invoke-JotReleaseStep node scripts/release.mjs windows dist
$version = (Get-Content dist/windows.json -Raw | ConvertFrom-Json).version
$zip = "dist/Jot-Windows-$version-$(Get-Date -Format yyyyMMdd-HHmmss).zip"
# 仅交接安装包、已签名清单和摘要，禁止把签名目录或旧版文件混入。
Compress-Archive -LiteralPath @('dist/Jot-Windows-x64.msi','dist/windows.json','dist/SHA256SUMS.txt') -DestinationPath $zip
Get-FileHash -LiteralPath $zip
Write-Output "已生成本地交接包 $zip"
