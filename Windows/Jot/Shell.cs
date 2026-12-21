using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Win32;
using Forms = System.Windows.Forms;

namespace Jot;

internal sealed partial class EditorWindow
{
    private int hotID = 1;
    private bool recordingKey;
    private string? hotKeyError;
    private bool Register(int id, Key key) => Desktop.RegisterHotKey(hwnd,id,key.Modifiers | 0x4000,key.KeyCode);

    private void RegisterKeys()
    {
        var key = settings["hotKey"]!.Deserialize<Key>(Disk.Json)!;
        if (Register(hotID, key)) RegisterAppend(key);
        else
        {
            hotKeyError = key.Label + " 已被占用，请在快捷键面板改键。";
            tray.ShowBalloonTip(4500, "Jot",hotKeyError, Forms.ToolTipIcon.Warning);
        }
    }

    private void RegisterAppend(Key key)
    {
        Desktop.UnregisterHotKey(hwnd,3);
        if (key.AppendKey() is not Key append) return;
        if (key.AppendConflict(settings["shortcuts"]!.AsObject()) || !Register(3,append))
            tray.ShowBalloonTip(3500,"Jot",$"快速追加键 {append.Label} 已占用，主快捷键仍可使用。",Forms.ToolTipIcon.Warning);
    }

    private object SetKey(string action, JsonNode node)
    {
        var next = settings.DeepClone().AsObject();
        var key = node.Deserialize<Key>(Disk.Json)!;
        var shortcuts = next["shortcuts"]!.AsObject();
        bool global = action == "global";
        var current = next["hotKey"]!.Deserialize<Key>(Disk.Json)!;
        key.ValidateShortcut(shortcuts,action,current);
        if (!global)
        {
            bool blocked = current.AppendConflict(shortcuts);
            shortcuts[action] = node.DeepClone();
            SavePreferences(next);
            if (blocked && hotKeyError == null) RegisterAppend(current);
        }
        else
        {
            if (key.Matches(next["hotKey"]) && hotKeyError == null) return settings;
            var candidate = 3 - hotID;
            if (!Register(candidate,key)) throw new InvalidDataException("快捷键被占用，保留原快捷键。");
            next["hotKey"] = node.DeepClone();
            try { SavePreferences(next); }
            catch { Desktop.UnregisterHotKey(hwnd,candidate); throw; }
            Desktop.UnregisterHotKey(hwnd,hotID);
            hotID = candidate;
            hotKeyError = null;
            RegisterAppend(key);
        }
        return settings;
    }

    private void SavePreferences(JsonObject value, bool fromWeb = false)
    {
        var (runtime, persisted) = Preferences.PrepareSave(
            settings, value, dock, preferredWidth, preferredHeight, floating, ref priorPin, fromWeb);
        notes.SavePreferences(persisted);
        settings = runtime;
        enabled = edgeToggle.Checked = runtime["edgeEnabled"]?.GetValue<bool>() ?? true;
        ApplyTopmost(Pinned);
        RefreshEdge();
        UpdateGlass();
    }

    private void SaveLayout(bool? showEdge = null)
    {
        var next = settings.DeepClone().AsObject();
        if (showEdge.HasValue) next["edgeEnabled"] = showEdge.Value;
        try
        {
            SavePreferences(next);
            Post(new { type="nativeSettings", settings });
        }
        catch (Exception ex) { tray.ShowBalloonTip(3000, "无法保存窗口设置",ex.Message, Forms.ToolTipIcon.Warning); }
    }

    private void Toggle(bool nearTray)
    {
        if (NoteOpen) RequestClose(false,true);
        else Open(nearTray);
    }

    private IntPtr Messages(IntPtr h, int msg, IntPtr w, IntPtr l, ref bool handled)
    {
        // 拦截发往顶层窗口的系统关机、注销或安装器会话关闭请求，先完成最后一次保存。
        if (msg == 0x0011)
        {
            handled = true;
            return FlushForSessionEnd() ? new IntPtr(1) : IntPtr.Zero;
        }
        if (msg == 0x0016)
        {
            if (w == IntPtr.Zero) sessionApproved = false;
            else { handled = true; Shutdown(); }
            return IntPtr.Zero;
        }
        if (msg == 0x1A && hwnd != IntPtr.Zero) Dispatcher.BeginInvoke(UpdateGlass);
        if (msg == 0x84 && IsVisible && !retracting)
        {
            int hit = Desktop.ResizeHit(this, l);
            if (hit != 0) { handled = true; return hit; }
        }
        if (msg == 0x214) resizing = true;
        if (msg == 0x232 && resizing)
        {
            resizing = false;
            preferredWidth = Math.Round(ActualWidth);
            preferredHeight = Math.Round(ActualHeight);
            SaveLayout();
        }
        if (msg == 0x312)
        {
            handled = true;
            // 已注册的快捷键由系统优先接收。录制期间转交按键，避免误触发收起或追加。
            if (recordingKey && IsActive)
            {
                Post(new { type="recordedKey", keyCode=(int)((l.ToInt64() >> 16) & 0xffff), modifiers=(int)(l.ToInt64() & 15) });
                return IntPtr.Zero;
            }
            if (w == hotID) Toggle(false);
            else if (w == 3) Open(command:"requestAppend");
        }
        return IntPtr.Zero;
    }

    private bool NoteOpen => !warmingUp && IsVisible && !retracting;
    private readonly TrayItem edgeToggle = new("贴边浮窗", "\uE90C");
    private void SetupTray()
    {
        var gesture = new TrayGesture();
        var toggle = new TrayItem("打开便签", "\uE7C3");
        var preferences = new TrayItem("设置", "\uE713");
        var exit = new TrayItem("退出 Jot", "\uE7E8");
        toggle.Click += (_,_) => Toggle(true);
        preferences.Click += (_,_) => Open(true,command:"requestSettings");
        exit.Click += (_,_) => RequestClose(true,false);
        edgeToggle.Checked = enabled;
        edgeToggle.Click += (_,_) => SaveLayout(!enabled);
        updateItem.Click += async (_,_) => await CheckUpdate();
        menu.Items.AddRange(new Forms.ToolStripItem[] { toggle, edgeToggle, preferences, updateItem, new Forms.ToolStripSeparator(), exit });
        TrayItem.StyleMenu(menu);
        menu.Opening += (_,_) => {
            trayBlur.Stop();
            toggle.Text = NoteOpen ? "收起便签" : "打开便签";
            toggle.Hint = hotKeyError == null ? settings["hotKey"]?["label"]?.ToString() : null;
            TrayItem.StyleMenu(menu);
        };
        menu.Closed += (_,_) => {
            if (!IsActive && !Pinned && NoteOpen) trayBlur.Start();
        };
        tray.ContextMenuStrip = menu;
        tray.Text = Title;
        tray.Icon = new System.Drawing.Icon(Path.Combine(AppContext.BaseDirectory,"Jot.ico"));
        tray.MouseDown += (_,e) => {
            if (e.Button == Forms.MouseButtons.Left) gesture.Press(NoteOpen);
        };
        tray.MouseUp += (_,e) => {
            if (e.Button != Forms.MouseButtons.Left) return;
            switch (gesture.Release(NoteOpen))
            {
                case TrayAction.Open: Open(true); break;
                case TrayAction.Hide: RequestClose(false,true); break;
            }
        };
        tray.Visible = true;
    }

    private object Login(bool? requested = null)
    {
        if (qa != null) return new { enabled=false, qa=true, message="验收实例不修改登录项" };
        using var key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run");
        var command = $"\"{Environment.ProcessPath}\" --background";
        if (requested == true) key.SetValue("Jot",command);
        if (requested == false) key.DeleteValue("Jot",false);
        return new { enabled=key.GetValue("Jot") as string == command, message="登录时在托盘启动" };
    }
}
