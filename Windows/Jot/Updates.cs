using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;

namespace Jot;

internal sealed partial class EditorWindow
{
    private static readonly HttpClient Updates = new(new HttpClientHandler { AllowAutoRedirect=false, UseCookies=false })
    {
        BaseAddress = new Uri("https://wasdtornado.github.io/Jot/"),
        Timeout = TimeSpan.FromSeconds(25),
        MaxResponseContentBufferSize = 16384
    };
    private readonly TrayItem updateItem = new("检查更新","\uE895");
    private readonly CancellationTokenSource lifetime = new();
    private bool checking;
    private (string Folder,WindowsRelease Release)? downloaded;
    private bool installing;

    private void UpdateStatus(string text, bool busy)
    {
        if (closing) return;
        updateItem.Text=text; updateItem.Enabled=!busy;
        Post(new {type="updateStatus",text,busy});
    }

    private bool ConfirmUpdate(string text, bool choice)
    {
        modal=true;
        try
        {
            var buttons=choice?MessageBoxButton.YesNo:MessageBoxButton.OK;
            var answer=IsVisible?MessageBox.Show(this,text,"Jot 更新",buttons,MessageBoxImage.Information):
                MessageBox.Show(text,"Jot 更新",buttons,MessageBoxImage.Information);
            return answer==MessageBoxResult.Yes;
        }
        finally { modal=false; }
    }

    private async Task<WindowsRelease?> FindRelease(CancellationToken token)
    {
        using var response=await Updates.GetAsync("windows.json",token);
        if (response.StatusCode==HttpStatusCode.NotFound)
            throw new InvalidDataException("Windows 更新源尚未发布。当前版本仍可正常使用。");
        response.EnsureSuccessStatusCode();
        var release=JsonSerializer.Deserialize<WindowsRelease>(await response.Content.ReadAsByteArrayAsync(token),Disk.Json)
            ?? throw new InvalidDataException("无法读取更新清单。");
        var assembly=typeof(EditorWindow).Assembly;
        using var reader=new StreamReader(assembly.GetManifestResourceStream("Jot.WindowsUpdate.pem")!);
        return release.IsNewer(reader.ReadToEnd(),assembly.GetName().Version!)?release:null;
    }

    private async Task DownloadUpdate(WindowsRelease release, CancellationToken token)
    {
        using var response=await Updates.GetAsync($"downloads/Jot-Windows-x64.msi?v={release.Version}",
            HttpCompletionOption.ResponseHeadersRead,token);
        response.EnsureSuccessStatusCode();
        var folder=Directory.CreateDirectory(Path.Combine(root,"updates",release.Version)).FullName;
        await using var source=await response.Content.ReadAsStreamAsync(token);
        await release.CopyVerified(source,Path.Combine(folder,"Jot-Windows-x64.msi"), token,
            new Progress<int>(percent=>{ if (checking && downloaded==null) UpdateStatus($"正在下载 {percent}%",true); }));
        downloaded=(folder,release);
    }

    private async Task CheckUpdate(bool automatic=false)
    {
        if (checking || closing || quit || modal || !ready) return;
        if (qa!=null)
        {
            if (!automatic) ConfirmUpdate("隔离验收实例不会连接正式更新源。",false);
            return;
        }
        checking=true;
        try
        {
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
            timeout.CancelAfter(TimeSpan.FromMinutes(8));
            if (downloaded==null)
            {
                UpdateStatus("正在检查更新",true);
                var release=await FindRelease(timeout.Token);
                if (closing || quit || modal) return;
                if (release==null)
                {
                    if (!automatic) ConfirmUpdate("已是最新版本。",false);
                    return;
                }
                if (!ConfirmUpdate($"发现 Jot {release.Version}（{release.Size/1048576d:F1} MB）。现在下载吗？",true)) return;
                UpdateStatus("正在下载",true);
                await DownloadUpdate(release,timeout.Token);
            }
            if (downloaded is { } package && !closing && !quit && !modal && ConfirmUpdate($"Jot {package.Release.Version} 已校验。现在保存便签、安装并重启吗？",true))
            {
                installing=true;
                RequestClose(true,false);
            }
        }
        catch (Exception ex)
        {
            if (!closing && !automatic)
                ConfirmUpdate(ex is InvalidDataException ? ex.Message : "更新失败，请稍后重试。\n"+ex.Message,false);
        }
        finally
        {
            checking=false;
            UpdateStatus(downloaded==null?"检查更新":"保存并继续更新",false);
        }
    }

    // 只有收到与当前关闭请求匹配的保存成功回执，才启动独立安装进程。
    private bool StartInstaller()
    {
        if (!installing || downloaded is not { } pending) return true;
        try
        {
            var target=Path.Combine(pending.Folder,"Jot.Update.exe");
            File.Copy(Path.Combine(AppContext.BaseDirectory,"Jot.Update.exe"),target,true);
            var start=new ProcessStartInfo(target) {UseShellExecute=false,WorkingDirectory=pending.Folder};
            start.ArgumentList.Add(Environment.ProcessId.ToString());
            start.ArgumentList.Add(pending.Release.Sha256);
            using var process=Process.Start(start) ?? throw new IOException("无法启动安装程序。");
            return true;
        }
        catch (Exception ex) { ConfirmUpdate("暂时无法安装更新。\n"+ex.Message,false); return false; }
    }
}
