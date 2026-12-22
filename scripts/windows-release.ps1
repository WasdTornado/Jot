#requires -Version 7.0
[CmdletBinding()]
param()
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
Invoke-JotReleaseStep npm.cmd ci --prefix Web
Invoke-JotReleaseStep npm.cmd run typecheck --prefix Web
Invoke-JotReleaseStep npm.cmd test --prefix Web
Invoke-JotReleaseStep node --test Analytics/worker.test.mjs scripts/release.test.mjs
Invoke-JotReleaseStep dotnet run --project Windows/Tests -c Release
Invoke-JotReleaseStep node scripts/interop.mjs --windows fixtures/mac-backup.json
& ./scripts/windows.ps1 -Package
# 只生成 MSI 和构建信息。更新清单由 Mac 使用本地钥匙串签名。
$msi = Get-Item -LiteralPath 'dist/Jot-Windows-x64.msi'
$db = (New-Object -ComObject WindowsInstaller.Installer).OpenDatabase($msi.FullName,0)
$view = $db.OpenView("SELECT ``Value`` FROM ``Property`` WHERE ``Property``='ProductVersion'")
$view.Execute()
$version = $view.Fetch().StringData(1)
$view.Close()
if ($version -ne ([xml](Get-Content Windows/Jot.wxs -Raw)).Wix.Package.Version) { throw 'MSI 版本与源码不符' }
if (!$env:GITHUB_ACTIONS -and !(Test-Path .git) -and (Test-Path BASELINE.txt)) {
    # 源码交接包中没有 Git 元数据，仅供本地验收。
    $commit = (Get-Content BASELINE.txt -Raw).Trim()
} else {
    $commit = git rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw '无法读取源码提交' }
}
if ($commit -notmatch '^[0-9a-f]{40}$') { throw '无法确定源码提交' }
if ($env:GITHUB_SHA -and $env:GITHUB_SHA -ne $commit) { throw '检出的源码与构建任务不符' }
[ordered]@{
    version=$version; commit=$commit; size=$msi.Length; sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $msi.FullName).Hash
} | ConvertTo-Json | Set-Content -LiteralPath dist/build.json -Encoding utf8NoBOM
Write-Output "已生成 Windows $version 的 MSI 和 build.json。"
