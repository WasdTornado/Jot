#requires -Version 7.0
param([switch]$BuildOnly)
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
if (!$BuildOnly -and !(Test-Path -LiteralPath "$env:LOCALAPPDATA\JotSigning\windows.p8.dpapi" -PathType Leaf)) {
    throw '请切换到原 Windows 签名账号。请勿创建新密钥。'
}
Invoke-JotReleaseStep npm.cmd ci --prefix Web
Invoke-JotReleaseStep npm.cmd run typecheck --prefix Web
Invoke-JotReleaseStep npm.cmd test --prefix Web
Invoke-JotReleaseStep node --test Analytics/worker.test.mjs scripts/release.test.mjs
Invoke-JotReleaseStep dotnet run --project Windows/Tests -c Release
Invoke-JotReleaseStep node scripts/interop.mjs --windows fixtures/mac-backup.json
& ./scripts/windows.ps1 -Package
if ($BuildOnly) {
    # 云构建只验安装数据库和生成交接信息，不访问个人账号的更新签名密钥。
    $msi = Get-Item -LiteralPath 'dist/Jot-Windows-x64.msi'
    $db = (New-Object -ComObject WindowsInstaller.Installer).OpenDatabase($msi.FullName,0)
    $view = $db.OpenView("SELECT ``Value`` FROM ``Property`` WHERE ``Property``='ProductVersion'")
    $view.Execute()
    $version = $view.Fetch().StringData(1)
    $view.Close()
    if ($version -ne ([xml](Get-Content Windows/Jot.wxs -Raw)).Wix.Package.Version) { throw 'MSI 版本与源码不符' }
    $commit = git rev-parse HEAD
    if ($LASTEXITCODE -ne 0 -or $commit -notmatch '^[0-9a-f]{40}$') { throw '无法确定源码提交' }
    if ($env:GITHUB_SHA -and $env:GITHUB_SHA -ne $commit) { throw '检出的源码与构建任务不符' }
    [ordered]@{
        version=$version; commit=$commit; size=$msi.Length; sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $msi.FullName).Hash
    } | ConvertTo-Json | Set-Content -LiteralPath dist/build.json -Encoding utf8NoBOM
    Write-Output "已构建 Windows $version，供本地验收与签名。"
    return
}
& ./scripts/windows-update.ps1
Invoke-JotReleaseStep node scripts/release.mjs windows dist
$version = (Get-Content dist/windows.json -Raw | ConvertFrom-Json).version
$zip = "dist/Jot-Windows-$version-$(Get-Date -Format yyyyMMdd-HHmmss).zip"
# 仅交接安装包、已签名清单和摘要，禁止把签名目录或旧版文件混入。
Compress-Archive -LiteralPath @('dist/Jot-Windows-x64.msi','dist/windows.json','dist/SHA256SUMS.txt') -DestinationPath $zip
Get-FileHash -LiteralPath $zip
Write-Output "已生成本地交接包 $zip"
