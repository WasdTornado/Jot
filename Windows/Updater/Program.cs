using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Windows.Forms;

// 在安装目录外运行，等待编辑器正常退出。独立使用 Windows 自带的 .NET Framework。
internal static class Installer
{
    [STAThread]
    static int Main(string[] args)
    {
        if (args.Length != 2 || !System.Text.RegularExpressions.Regex.IsMatch(args[1], "^[A-F0-9]{64}$")) return 2;
        var folder = AppDomain.CurrentDomain.BaseDirectory;
        var package = Path.Combine(folder, "Jot-Windows-x64.msi");
        var client = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Programs", "Jot", "Jot.exe");
        try
        {
            Process parent = null;
            try { parent = Process.GetProcessById(int.Parse(args[0])); }
            catch (ArgumentException) { }
            if (parent != null && !parent.WaitForExit(30000)) throw new IOException("Jot 仍在运行，已取消更新。");
            using (var file = File.Open(package, FileMode.Open, FileAccess.Read, FileShare.Read))
            using (var hash = SHA256.Create())
            {
                if (BitConverter.ToString(hash.ComputeHash(file)).Replace("-","") != args[1])
                    throw new InvalidDataException("更新文件已变化，安装已取消。");
                var start = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"msiexec.exe"),
                    "/i \"" + package + "\" /passive /norestart /L*v \"" + Path.Combine(folder,"install.log") + "\"");
                start.UseShellExecute = false;
                using (var install = Process.Start(start))
                {
                    install.WaitForExit();
                    if (install.ExitCode != 0 && install.ExitCode != 3010)
                        throw new IOException("安装返回 " + install.ExitCode + "，请查看本机更新日志。");
                }
            }
            try { File.Delete(package); } catch (IOException) { }
        }
        catch (Exception e)
        {
            MessageBox.Show(e.Message,"Jot 更新",MessageBoxButtons.OK,MessageBoxIcon.Warning);
            return 1;
        }
        if (File.Exists(client)) Process.Start(client,"--background");
        return 0;
    }
}
