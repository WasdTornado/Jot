param([switch]$Initialize)
$ErrorActionPreference = 'Stop'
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
    $msi = Get-Item dist/Jot-Windows-x64.msi
    $installer = New-Object -ComObject WindowsInstaller.Installer
    $db = $installer.OpenDatabase($msi.FullName,0)
    $view = $db.OpenView("SELECT ``Value`` FROM ``Property`` WHERE ``Property``='ProductVersion'")
    $view.Execute()
    $version = $view.Fetch().StringData(1)
    $view.Close()
    $sourceVersion = ([xml](Get-Content Windows/Jot.wxs -Raw)).Wix.Package.Version
    if ($version -ne $sourceVersion) { throw '请先构建当前版本的 MSI。' }
    $sha = (Get-FileHash -LiteralPath $msi.FullName).Hash
    $message = [Text.Encoding]::UTF8.GetBytes("Jot-Windows-x64`n$version`n$($msi.Length)`n$sha")
    $signature = [Convert]::ToBase64String($key.SignData($message,[Security.Cryptography.HashAlgorithmName]::SHA256))
    $manifest = [ordered]@{version=$version; size=$msi.Length; sha256=$sha; signature=$signature}
    $manifest | ConvertTo-Json | Set-Content dist/windows.json -Encoding utf8NoBOM
    "$($sha.ToLowerInvariant())  $($msi.Name)" | Set-Content dist/SHA256SUMS.txt -Encoding ascii
    Write-Output "已生成 $version 的本地更新清单，未上传。"
} finally {
    if ($raw) { [Array]::Clear($raw,0,$raw.Length) }
    $key.Dispose()
}
