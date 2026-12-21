using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Forms = System.Windows.Forms;

namespace Jot;

internal sealed partial class EditorWindow : Window
{
    private const string Origin = "https://jot.local/index.html";
    private static readonly string Assets = Path.Combine(AppContext.BaseDirectory,"Web");
    private readonly WebView2CompositionControl web = new() { DefaultBackgroundColor = System.Drawing.Color.Transparent };
    private readonly Grid sheet = new();
    private readonly Forms.NotifyIcon tray = new();
    private readonly TrayMenu menu = new();
    private readonly DispatcherTimer monitor = new() { Interval = TimeSpan.FromMilliseconds(500) };
    private readonly DispatcherTimer trayBlur = new() { Interval = TimeSpan.FromMilliseconds(100) };
    private readonly EdgeWindow edge;
    private FoldWindow? strip;
    private bool folding, warmingUp;
    private readonly string root;
    private readonly string? qa;
    private readonly Notes notes;
    private readonly Page[] pages;
    private readonly IntPtr hwnd;
    private JsonObject settings;
    private bool enabled, floating, priorPin, ready, loading = true, modal, closing;
    private string? pendingCommand;
    private int? pendingIndex;
    private IntPtr previous;
    private string? flushID;
    private bool quit, restoreFocus, resizing, retracting;
    private double preferredWidth, preferredHeight;
    private int scaleChange;
    private Dock dock;
    private Forms.Screen DockScreen => Forms.Screen.AllScreens.FirstOrDefault(s => s.DeviceName == dock.Device)
        ?? Forms.Screen.PrimaryScreen!;
    private bool Pinned => settings["pinned"]!.GetValue<bool>();

    private DispatcherFrame? sessionFrame;
    private bool sessionFlushed, sessionApproved;
    private string PageTitle(int index) => Notes.DisplayName(settings, pages[index].Id, pages[index].Name);

    public EditorWindow(string root, string? qa)
    {
        this.root = root;
        this.qa = qa;
        notes = new(root);
        var defaults = Disk.Read<JsonObject>(Path.Combine(Assets,"defaults.json"));
        pages = defaults["pages"]!.Deserialize<Page[]>(Disk.Json)!;
        var saved = File.Exists(notes.PreferencesPath) ? Disk.Read<JsonObject>(notes.PreferencesPath) : null;
        settings = Preferences.Load(defaults["settings"]!.AsObject(), saved);
        enabled = settings["edgeEnabled"]?.GetValue<bool>() ?? true;
        dock = Preferences.ReadDock(settings["dock"]);
        preferredWidth = settings["windowWidth"]!.GetValue<double>();
        preferredHeight = settings["windowHeight"]!.GetValue<double>();
        settings["pageNames"] = JsonSerializer.SerializeToNode(notes.Names);
        edge = new(pages, PageTitle,
            (i,pose) => Open(index:i, pose:pose), MoveDock);

        Title = qa == null ? "Jot" : "Jot QA " + qa;
        WindowStyle = WindowStyle.None;
        ResizeMode = ResizeMode.CanResize;
        MinWidth = 360; MinHeight = 340;
        AllowsTransparency = true;
        Background = Brushes.Transparent;
        ShowInTaskbar = false;
        ApplyTopmost(Pinned);
        Width = 480; Height = 468;
        SizeChanged += (_,_) => UpdateClip();
        LocationChanged += (_,_) => PositionBackdrop();
        DpiChanged += RefreshEditorScale;
        sheet.Background = cover;
        sheet.Children.Add(web);
        Content = sheet;
        hwnd = Desktop.Handle(this);
        if (qa == null) Desktop.ToolWindow(this,false);
        HwndSource.FromHwnd(hwnd).AddHook(Messages);
        Closing += (_,e) => { if (!closing) { e.Cancel = true; RequestClose(false,true); } };
        Activated += (_,_) => trayBlur.Stop();
        Deactivated += (_,_) => Dispatcher.BeginInvoke(DispatcherPriority.Background, () => CloseOnBlur(false));
        trayBlur.Tick += (_,_) => CloseOnBlur(true);
        SetupTray();
        monitor.Tick += (_,_) => RefreshEdge();
    }

    private async void RefreshEditorScale(object sender, DpiChangedEventArgs e)
    {
        UpdateClip();
        // 等显示设置稳定后再刷新，避免 WebView2 重建合成面时沿用上一档的像素尺寸。
        var change = ++scaleChange;
        await Task.Delay(500);
        if (change != scaleChange || closing || !web.IsLoaded || web.ActualWidth <= 1 || web.ActualHeight <= 1) return;
        // 逻辑尺寸未变时没有 SizeChanged。让编辑器短暂内缩一个逻辑像素，跨帧恢复满铺。
        web.Margin = new Thickness(0, 0, 1, 1);
        await Task.Delay(100);
        web.ClearValue(MarginProperty);
    }

    private void CloseOnBlur(bool delayed)
    {
        trayBlur.Stop();
        if (IsActive || Pinned || modal || menu.Visible || !NoteOpen || closing || loading) return;
        // Explorer 有时在放开鼠标后才一次性投递托盘按下和抬起事件。
        // 折叠区仍在前台时等待点击，离开任务栏或切到其他程序时恢复正常失焦收起。
        bool pressed = Desktop.GetAsyncKeyState(1)<0 || Desktop.GetAsyncKeyState(2)<0;
        if (TrayGesture.WaitForShell(Desktop.ForegroundClass(),delayed,pressed))
        {
            trayBlur.Start();
            return;
        }
        RequestClose(false,false);
    }

    public async Task Start(bool quiet)
    {
        try
        {
            RegisterKeys();
            if (!quiet) Open();
            else { warmingUp = true; ShowActivated = false; Opacity = 0; Show(); }
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(root, "WebView2"));
            await web.EnsureCoreWebView2Async(env);
            web.AllowExternalDrop = false;
            var core = web.CoreWebView2;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsPinchZoomEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsStatusBarEnabled = false;
            core.SetVirtualHostNameToFolderMapping("jot.local", Assets, CoreWebView2HostResourceAccessKind.Deny);
            core.NavigationStarting += (_,e) => e.Cancel = e.Uri != Origin || ready;
            core.NewWindowRequested += (_,e) => e.Handled = true;
            core.PermissionRequested += (_,e) => e.State = CoreWebView2PermissionState.Deny;
            core.WebMessageReceived += Receive;
            core.NavigationCompleted += (_,e) => {
                if (!e.IsSuccess && !ready) Fail("本地编辑器加载失败 " + e.WebErrorStatus);
            };
            FinishWarmup();
            core.Navigate(Origin);
            _ = WatchStartupAsync();
            monitor.Start();
            RefreshEdge();
        }
        catch (Exception ex) { Fail("无法启动本地编辑器。请检查 WebView2 Runtime。\n" + ex.Message); }
    }

    // 页面脚本若在发出就绪信号前异常中断，超时解除加载锁，保证失焦与关闭仍可正常响应。
    private async Task WatchStartupAsync()
    {
        try { await Task.Delay(TimeSpan.FromSeconds(8), lifetime.Token); }
        catch (TaskCanceledException) { return; }
        if (!ready && loading && !closing) loading = false;
    }

    // 后台启动时的透明窗口只用于加载 WebView2。提前唤起后，加载结束不能再次隐藏便签。
    private void FinishWarmup()
    {
        if (!warmingUp) return;
        warmingUp = false;
        Hide();
        Opacity = 1;
        ShowActivated = true;
    }

    private void Fail(string reason)
    {
        MessageBox.Show(reason, "Jot", MessageBoxButton.OK, MessageBoxImage.Error);
        Shutdown();
    }

    private void MoveDock(Forms.Screen screen, RailPose held, Dock? target, double progress)
    {
        if (!floating && IsVisible && !retracting)
        {
            var scale = Desktop.Scale(screen);
            var rect = held.Follow(dock, screen.WorkingArea, scale, preferredWidth, preferredHeight, target, progress);
            Desktop.SetBounds(this, rect);
        }
        if (target == null || progress < 1) return;
        dock = target;
        SaveLayout();
    }

    private void RefreshEdge()
    {
        if (closing || edge.Tracking) return;
        var screen = DockScreen;
        if (!EdgeMotion.ShowRail(enabled, enabled && Desktop.FullScreen(screen), fromEdge, revealing, retracting))
        {
            if (edge.IsVisible) edge.Hide();
            return;
        }
        edge.Skin = RailSkins.Parse(settings["edgeSkin"]?.ToString());
        edge.Attach(screen, dock);
    }

    private void Position(bool nearTray)
    {
        bool attached = enabled && !nearTray;
        var screen = attached ? DockScreen : Desktop.Current;
        var area = screen.WorkingArea;
        var scale = Desktop.Scale(screen);
        if (attached)
        {
            var rect = dock.Place(area,scale,preferredWidth,preferredHeight);
            Width = rect.Width/scale;
            Height = rect.Height/scale;
            Desktop.SetBounds(this, rect);
            return;
        }
        Width = Math.Min(preferredWidth, area.Width / scale);
        Height = Math.Min(preferredHeight, area.Height / scale);
        var cursor = Forms.Cursor.Position;
        double right = area.Right - (nearTray ? 14 : 24) * scale;
        double center = area.Top + area.Height / 2d;
        if (nearTray)
        {
            bool collapsed = area.Contains(cursor);
            right = collapsed ? right : Math.Min(right, cursor.X + Width * scale / 2);
            center = collapsed ? area.Bottom - (Height/2 + 12)*scale : cursor.Y;
        }
        Desktop.Place(this,screen,right,center);
    }

    public void Open(bool nearTray = false, int? index = null, Pose? pose = null, string? command = null)
    {
        if (closing || modal || quit) return;
        FinishWarmup();
        folding = false;
        FoldWindow? expanding = null;
        if (strip?.IsVisible == true && (!IsVisible || retracting))
        {
            if (strip.Relocated)
            {
                var center = strip.Anchor;
                var screen = Forms.Screen.FromPoint(new((int)center.X,(int)center.Y));
                var scale = Desktop.Scale(screen);
                SetFloating(true);
                Desktop.Place(this,screen,center.X+Width*scale/2,center.Y+Height*scale/2);
            }
            if (!nearTray && !pose.HasValue) expanding=strip;
            else
            {
                strip.Hide();
                Post(new {type="quickPanel",mode="strip"});
            }
        }
        else if (!IsVisible) Post(new {type="quickPanel", mode="menu"});
        trayBlur.Stop();
        sessionApproved = false;
        flushID = null;
        var foreground = Desktop.GetForegroundWindow();
        if (foreground != hwnd && foreground != IntPtr.Zero) previous = foreground;
        bool showing = !IsVisible || retracting;
        retracting = false;
        if (expanding == null && !floating && (showing || index.HasValue)) Position(nearTray);
        if (index.HasValue && !floating) fromEdge = true;
        pendingIndex = index; pendingCommand = command;
        if (showing)
        {
            // 先设置首帧，再显示原生窗口，避免短暂闪出上一次的整张便签。
            if (expanding != null) ExpandStrip(expanding);
            else
            {
                BeginReveal(floating || nearTray ? null : pose);
                if (!IsVisible) Show();
            }
            if (ready && !revealing) UpdateGlass();
            RefreshEdge();
        }
        Activate();
        Desktop.SetForegroundWindow(hwnd);
        FocusContent();
    }

    private void FocusContent()
    {
        if (!ready || !IsVisible) return;
        web.Focus();
        if (pendingIndex is int i) Post(new { type="selectPage", index=i });
        Post(new { type = pendingCommand ?? "focusEditor" });
        pendingCommand = null; pendingIndex = null;
    }

    private void SetFloating(bool value)
    {
        if (value == floating) return;
        if (value) priorPin = Pinned;
        floating = value;
        settings["pinned"] = value || priorPin;
        ApplyTopmost(Pinned);
        if (!value) Position(false);
        Post(new { type="nativeSettings", settings });
        Post(new { type="windowMode", floating });
    }

    private void ShowStrip()
    {
        strip?.Close();
        var dark = settings["skin"]?.ToString()=="moon" || settings["theme"]?.ToString()=="dark" ||
            (settings["theme"]?.ToString()=="system" && Microsoft.Win32.Registry.GetValue(Personalize,"AppsUseLightTheme",1) is 0);
        string? image=settings["decorations"]?.GetValue<bool>()!=false &&
            settings["skin"]?.ToString() is string skin && skin is "sea" or "ink" or "moon" or "citrus" or "sakura" or "manuscript"
            ? Path.Combine(Assets,"assets","skins",skin+".webp") : null;
        strip = new FoldWindow(pages, PageTitle,
            i => notes.Load(pages[i].Id).Snapshot is { } note ? FoldPreview.Read(note.Document,note.Revision) : new("空白便签",[]),
            i=>Open(index:i),
            (i,revision,index,request)=>Post(new {type="widgetToggle",pageID=pages[i].Id,revision,index,request}),
            dark,image);
        var anchor=PointToScreen(new(ActualWidth/2,0));
        strip.Fold(anchor, Math.Max(0,Array.FindIndex(pages,p=>p.Id==settings["pageID"]?.ToString())));
    }

    // 系统注销、关机或安装器请求关闭时，在会话结束前推进消息循环完成最后一次落盘。
    public bool FlushForSessionEnd()
    {
        if (closing || !ready || sessionApproved) return true;
        if (sessionFrame != null)
        {
            Dispatcher.PushFrame(sessionFrame);
            return sessionFlushed;
        }
        trayBlur.Stop();
        var frame = new DispatcherFrame();
        sessionFrame = frame;
        sessionFlushed = false;
        flushID = Guid.NewGuid().ToString("N");
        var timeout = new DispatcherTimer(DispatcherPriority.Send, Dispatcher)
        {
            Interval = TimeSpan.FromMilliseconds(2500)
        };
        timeout.Tick += (_,_) => { timeout.Stop(); frame.Continue = false; };
        timeout.Start();
        try
        {
            Post(new { type = "requestFlush", requestID = flushID });
            Dispatcher.PushFrame(frame);
        }
        finally
        {
            timeout.Stop();
            sessionFrame = null;
        }
        if (sessionFlushed) sessionApproved = true;
        else if (!closing)
        {
            flushID = null;
            if (!IsVisible) Open();
            else if (IsActive) FocusContent();
        }
        return sessionFlushed;
    }

    private void RequestClose(bool exit, bool active, bool fold = false)
    {
        if (modal || closing || (retracting && !exit)) return;
        trayBlur.Stop();
        switch (Preferences.DecideClose(ready, exit, active, fold))
        {
            case CloseDecision.ShutdownNow: Shutdown(); return;
            case CloseDecision.HideNow:
                FinishWarmup();
                if (IsVisible) { Hide(); RefreshEdge(); }
                return;
            case CloseDecision.Ignore: return;
        }
        quit |= exit;
        if (exit || flushID == null) folding = fold && !exit;
        if (flushID != null) return;
        restoreFocus = active && IsActive;
        flushID = Guid.NewGuid().ToString("N");
        Post(new {type="requestFlush", requestID=flushID});
    }

    private void CompleteClose(string? id, bool ok)
    {
        if (id == null || id != flushID) return;
        flushID = null;
        if (sessionFrame != null)
        {
            sessionFlushed = ok;
            sessionFrame.Continue = false;
            return;
        }
        if (!ok) { installing = folding = quit = false; if (!IsVisible) Open(); else if (IsActive) FocusContent(); return; }
        if (quit) {
            if (StartInstaller()) Shutdown();
            else installing=quit=false;
            return;
        }
        var returnTo = restoreFocus && IsActive ? previous : IntPtr.Zero;
        retracting = true;
        if (folding)
        {
            fromEdge=false;
            ShowStrip();
        }
        else strip?.Hide();
        RefreshEdge();
        BeginRetraction(() => {
            if (!retracting || closing) return;
            bool restore = returnTo != IntPtr.Zero && IsActive;
            folding=false;
            Hide();
            retracting = false;
            if (restore) Desktop.SetForegroundWindow(returnTo);
            RefreshEdge();
        });
    }

    public void ReleaseResources()
    {
        if (closing) return;
        closing = true;
        if (sessionFrame != null) sessionFrame.Continue = false;
        lifetime.Cancel();
        trayBlur.Stop();
        monitor.Stop();
        Desktop.UnregisterHotKey(hwnd, hotID);
        Desktop.UnregisterHotKey(hwnd, 3);
        tray.Visible = false;
        tray.Dispose(); menu.Dispose();
        strip?.Close(); edge.Close(); backdrop?.Close(); web.Dispose();
        target?.Dispose(); compositor?.Dispose();
    }

    private void Shutdown()
    {
        ReleaseResources();
        Application.Current?.Shutdown();
    }
}
