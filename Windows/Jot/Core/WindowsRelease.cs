using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace Jot;

internal sealed record WindowsRelease(string Version, long Size, string Sha256, string Signature)
{
    // 下载路径只能由通过校验的规范版本号构造，不接受清单提供的任意 URL。
    private System.Version ParsedVersion()
    {
        if (!System.Version.TryParse(Version, out var value) || value.Build < 0 ||
            value.Revision >= 0 || value.ToString() != Version)
            throw new InvalidDataException("更新版本号无效。");
        return value;
    }

    public string InstallerPath => $"downloads/{ParsedVersion()}/Jot-Windows-x64.msi";

    public bool IsNewer(string publicKey, Version current)
    {
        var version = ParsedVersion();
        if (Size is <=0 or >268435456 || !Regex.IsMatch(Sha256 ?? "", @"\A[0-9A-F]{64}\z") ||
            Signature?.Length!=88)
            throw new InvalidDataException("更新清单格式错误。");
        // 将目标平台、版本、长度、摘要一起签名。下载地址由客户端确定。
        using var key = ECDsa.Create();
        key.ImportFromPem(publicKey);
        var message = Encoding.UTF8.GetBytes(FormattableString.Invariant($"Jot-Windows-x64\n{Version}\n{Size}\n{Sha256}"));
        Span<byte> sig=stackalloc byte[64];
        if (!Convert.TryFromBase64String(Signature,sig,out int length) || length!=64 ||
            !key.VerifyData(message,sig,HashAlgorithmName.SHA256))
            throw new InvalidDataException("无法验证更新签名，已取消下载。");
        return version > new Version(current.Major,current.Minor,current.Build);
    }

    public async Task CopyVerified(Stream source, string path, CancellationToken token, IProgress<int>? progress=null)
    {
        var temp = path + "." + Guid.NewGuid().ToString("N") + ".part";
        try
        {
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            long total=0;
            var buffer=new byte[81920];
            await using (var output = new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None,81920,true))
            {
                int previous=-1;
                while(true)
                {
                    var read = await source.ReadAsync(buffer,token).ConfigureAwait(false);
                    if (read==0) break;
                    total+=read;
                    if(total>Size) throw new InvalidDataException("安装包超出预期大小。");
                    hash.AppendData(buffer,0,read);
                    await output.WriteAsync(buffer.AsMemory(0,read),token).ConfigureAwait(false);
                    int percent=(int)(100*total/Size);
                    if(percent!=previous) { previous=percent; progress?.Report(percent); }
                }
            }
            if(total!=Size || Convert.ToHexString(hash.GetHashAndReset())!=Sha256)
                throw new InvalidDataException("安装包不完整或校验失败，已取消安装。");
            File.Move(temp,path,true);
        }
        finally { File.Delete(temp); }
    }
}
