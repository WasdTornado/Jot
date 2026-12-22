param([switch]$Initialize, [string]$BridgeMsi, [string]$ExpectedSha256)
$ErrorActionPreference = 'Stop'
if ($BridgeMsi) {
    if ($Initialize -or $ExpectedSha256 -notmatch '^[A-Fa-f0-9]{64}$') { throw '过渡签名必须提供 Mac 已核对的安装包摘要，不能初始化密钥。' }
    $BridgeMsi = (Resolve-Path -LiteralPath $BridgeMsi).Path
}
Set-Location -LiteralPath (Join-Path $PSScriptRoot '..')
$folder = Join-Path $env:LOCALAPPDATA 'JotSigning'
$secret = Join-Path $folder 'windows.p8.dpapi'
$pub = Join-Path $PWD 'Windows/update-public.pem'
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
$key = [Security.Cryptography.ECDsa]::Create([Security.Cryptography.ECCurve+NamedCurves]::nistP256)
try {
    if ($Initialize) {
        if ((Test-Path $secret) -or (Test-Path $pub)) { throw '已有密钥，不会覆盖。' }
        New-Item -ItemType Directory -Force -Path $folder | Out-Null
        $protected = [Security.Cryptography.ProtectedData]::Protect($key.ExportPkcs8PrivateKey(),$null,$scope)
        [IO.File]::WriteAllBytes($secret,$protected)
        [IO.File]::WriteAllText($pub,$key.ExportSubjectPublicKeyInfoPem())
        return
    }
    $raw = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($secret),$null,$scope)
    $used = 0
    $key.ImportPkcs8PrivateKey($raw,[ref]$used)
    if ($key.ExportSubjectPublicKeyInfoPem() -ne [IO.File]::ReadAllText($pub).Trim().Replace("`r","")) { throw '签名密钥不匹配。' }
    # 过渡版只为已经构建的同一份 MSI 签名，重建会改变摘要。
    $msi = if ($BridgeMsi) { Get-Item -LiteralPath $BridgeMsi } else { Get-Item dist/Jot-Windows-x64.msi }
    if ($BridgeMsi -and (Get-FileHash -Algorithm SHA256 -LiteralPath $msi.FullName).Hash -ne $ExpectedSha256) { throw '过渡安装包摘要不匹配' }
    $installer = New-Object -ComObject WindowsInstaller.Installer
    $db = $installer.OpenDatabase($msi.FullName,0)
    $view = $db.OpenView("SELECT ``Value`` FROM ``Property`` WHERE ``Property``='ProductVersion'")
    $view.Execute()
    $version = $view.Fetch().StringData(1)
    $view.Close()
    $sourceVersion = ([xml](Get-Content Windows/Jot.wxs -Raw)).Wix.Package.Version
    if ($version -ne $sourceVersion) { throw '请先构建当前版本的 MSI。' }
    $sha = (Get-FileHash -LiteralPath $msi.FullName).Hash
    if ($BridgeMsi -and ($sha -ne $ExpectedSha256 -or [version]$version -le [version]'0.3.1')) { throw '仅为核对后的新版本生成过渡清单' }
    $message = [Text.Encoding]::UTF8.GetBytes("Jot-Windows-x64`n$version`n$($msi.Length)`n$sha")
    $signature = [Convert]::ToBase64String($key.SignData($message,[Security.Cryptography.HashAlgorithmName]::SHA256))
    $manifest = [ordered]@{version=$version; size=$msi.Length; sha256=$sha; signature=$signature}
    if ($BridgeMsi) {
        $target = Join-Path $msi.DirectoryName 'legacy-windows.json'
        if (Test-Path -LiteralPath $target) { throw '过渡清单已存在，请先核实原件' }
        $manifest | ConvertTo-Json | Set-Content -LiteralPath $target -Encoding utf8NoBOM
        Write-Output "只需回传 $target"
        return
    }
    $manifest | ConvertTo-Json | Set-Content dist/windows.json -Encoding utf8NoBOM
    "$($sha.ToLowerInvariant())  $($msi.Name)" | Set-Content dist/SHA256SUMS.txt -Encoding ascii
    Write-Output "已生成 $version 的本地更新清单，未上传。"
} finally {
    if ($raw) { [Array]::Clear($raw,0,$raw.Length) }
    $key.Dispose()
}
