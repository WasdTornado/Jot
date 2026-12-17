param([switch]$Package)
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
$local = "$env:LOCALAPPDATA\JotTools\dotnet"
if (Test-Path "$local\dotnet.exe") { $env:Path = "$local;$env:Path" }
$env:DOTNET_CLI_TELEMETRY_OPTOUT = "1"
function Invoke-JotTool([string]$tool) {
    & $tool @args
    if ($LASTEXITCODE -ne 0) { throw "$tool 执行失败，退出码 $LASTEXITCODE" }
}
if (!(Test-Path Web/node_modules/esbuild)) { Invoke-JotTool npm.cmd ci --prefix Web }
Invoke-JotTool node scripts/build-windows.mjs
# 只清理本脚本专用的发布目录，避免升级后把旧 DLL 混入安装包。
$publish = [IO.Path]::GetFullPath((Join-Path $PWD ".build\publish"))
if (Test-Path -LiteralPath $publish) {
    $resolved = (Resolve-Path -LiteralPath $publish).Path
    if ($resolved -ne $publish -or (Get-Item $publish).LinkType -or (Get-Item .build).LinkType) { throw "发布路径异常" }
    Remove-Item -LiteralPath $resolved -Recurse -Force
}
Invoke-JotTool dotnet publish Windows/Jot -c Release -r win-x64 --self-contained true '-p:DebugType=None' '-p:SatelliteResourceLanguages=zh-Hans' -o .build/publish
$dependencies = (Get-Content .build/publish/Jot.deps.json -Raw | ConvertFrom-Json).libraries
$packages = (Get-Content Windows/Jot/obj/project.assets.json -Raw | ConvertFrom-Json).packageFolders.PSObject.Properties.Name | Select-Object -First 1
foreach ($name in $dependencies.PSObject.Properties.Name) {
    if ($name -match '^runtimepack\.(.+)/(.+)$') {
        $pack = $Matches[1]
        $source = Join-Path $packages "$pack\$($Matches[2])"
        Get-ChildItem $source -File | Where-Object { $_.Name -match '^(LICENSE|THIRD-PARTY-NOTICES)' } | ForEach-Object {
            Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $publish "$pack-$($_.Name)")
        }
    }
}
if (!$Package) { return }
if (!(Test-Path .build/tools/wix.exe)) {
    Invoke-JotTool dotnet tool install wix --version 5.0.2 --tool-path .build/tools
}
Invoke-JotTool .build/tools/wix.exe build Windows/Jot.wxs -wx -arch x64 -intermediateFolder .build/wix -o dist/Jot-Windows-x64.msi
Get-FileHash dist/Jot-Windows-x64.msi
