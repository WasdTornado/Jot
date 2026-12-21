using System;
using System.IO;
using System.Threading;
using System.Text.RegularExpressions;
using System.Windows;
using System.Security.Principal;

namespace Jot;

internal static class Program
{
    [STAThread]
    public static void Main(string[] args)
    {
        bool quiet = args is ["--background"];
        string? qa = args is ["--qa", var label] && Regex.IsMatch(label, "^[a-z][a-z0-9-]{0,39}$") ? label : null;
        if (args.Length != 0 && !quiet && qa == null) { MessageBox.Show("请使用 --qa 小写验收名。"); return; }
        var root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            qa == null ? "Jot" : Path.Combine("JotQA", qa));
        var key = $@"Local\Jot-{WindowsIdentity.GetCurrent().User}-{qa ?? "main.profile"}";
        using var signal = new EventWaitHandle(false, EventResetMode.AutoReset, key + "-show");
        using var mutex = new Mutex(true, key, out var owner);
        if (!owner) { if (!quiet) signal.Set(); return; }
        try
        {
            var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
            var editor = new EditorWindow(root, qa);
            var wakeup = ThreadPool.RegisterWaitForSingleObject(signal, (_,_) =>
                app.Dispatcher.BeginInvoke(() => editor.Open()), null, -1, false);
            app.SessionEnding += (_,e) => { if (!editor.FlushForSessionEnd()) e.Cancel = true; };
            app.Exit += (_,_) => editor.ReleaseResources();
            app.Startup += async (_,_) => await editor.Start(quiet);
            app.Run();
            wakeup.Unregister(null);
        }
        catch (Exception ex) { MessageBox.Show(ex.Message, "Jot 启动失败"); }
    }
}
