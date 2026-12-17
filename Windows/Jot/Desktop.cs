using System;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using Screen = System.Windows.Forms.Screen;
using Cursor = System.Windows.Forms.Cursor;

namespace Jot;

internal static class Desktop
{
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr hwnd, System.Text.StringBuilder name, int size);
    public static string ForegroundClass()
    {
        var name = new System.Text.StringBuilder(128);
        GetClassName(GetForegroundWindow(),name,name.Capacity);
        return name.ToString();
    }
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr hwnd, int id, int modifiers, int key);
    [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr hwnd, int id);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hwnd, out RectI rect);
    [DllImport("user32.dll")] private static extern bool IsZoomed(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern IntPtr MonitorFromPoint(System.Drawing.Point point, int flags);
    [DllImport("shcore.dll")] private static extern int GetDpiForMonitor(IntPtr monitor, int mode, out uint x, out uint y);
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] private static extern int GetStyle(IntPtr window, int index);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongW")] private static extern int SetStyle(IntPtr window, int index, int value);
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] public static extern bool ReleaseCapture();
    [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hwnd, int message, IntPtr wparam, IntPtr lparam);
    [DllImport("user32.dll")] private static extern IntPtr GetShellWindow();
    [StructLayout(LayoutKind.Sequential)] private struct RectI { public int Left, Top, Right, Bottom; }

    public static IntPtr Handle(Window w) => new WindowInteropHelper(w).EnsureHandle();
    public static void ToolWindow(Window w, bool passive)
    {
        var hwnd = Handle(w);
        SetStyle(hwnd, -20, GetStyle(hwnd, -20) | 0x80 | (passive ? 0x08000000 : 0));
    }

    public static Screen Current => Screen.FromPoint(Cursor.Position);
    public static void SetBounds(Window window, System.Drawing.Rectangle rect) =>
        SetWindowPos(Handle(window), IntPtr.Zero, rect.X, rect.Y, rect.Width, rect.Height, 0x14);

    // WM_NCHITTEST 必须使用有符号的屏幕像素，不能把副屏的负坐标当成无符号数。
    public static int ResizeHit(Window window, IntPtr point)
    {
        var p = window.PointFromScreen(new Point((short)point.ToInt64(), (short)(point.ToInt64() >> 16)));
        int x = p.X < 15 ? -1 : p.X >= window.ActualWidth - 15 ? 1 : 0;
        int y = p.Y < 15 ? -1 : p.Y >= window.ActualHeight - 15 ? 1 : 0;
        if (x != 0 && y != 0) return (y < 0 ? 13 : 16) + (x > 0 ? 1 : 0);
        if (p.X < 5) return 10;
        if (p.X >= window.ActualWidth - 5) return 11;
        if (p.Y < 5) return 12;
        return p.Y >= window.ActualHeight - 5 ? 15 : 0;
    }
    public static double Scale(Screen screen)
    {
        var monitor = MonitorFromPoint(screen.Bounds.Location, 2);
        return GetDpiForMonitor(monitor, 0, out var x, out _) == 0 && x > 0 ? x / 96d : 1;
    }

    public static void Place(Window w, Screen screen, double right, double center)
    {
        var area = screen.WorkingArea;
        var scale = Scale(screen);
        var width = (int)Math.Round(w.Width * scale);
        var height = (int)Math.Round(w.Height * scale);
        var left = Math.Clamp((int)Math.Round(right - width), area.Left, Math.Max(area.Left, area.Right - width));
        var top = Math.Clamp((int)Math.Round(center - height / 2d), area.Top, Math.Max(area.Top, area.Bottom - height));
        SetWindowPos(Handle(w), IntPtr.Zero, left, top, width, height, 0x14);
    }

    public static bool FullScreen(Screen screen)
    {
        var hwnd = GetForegroundWindow();
        var b = screen.Bounds;
        return hwnd != IntPtr.Zero && hwnd != GetShellWindow() && !IsZoomed(hwnd)
            && GetWindowRect(hwnd, out var r) && r.Left <= b.Left && r.Top <= b.Top && r.Right >= b.Right && r.Bottom >= b.Bottom;
    }
}
