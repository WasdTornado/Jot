using System;
using Windows.UI.Composition;
using WinRT;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Animation;
using Microsoft.Win32;

namespace Jot;

internal sealed partial class EditorWindow
{
    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
    [ComImport, Guid("29E691FA-4567-4DCA-B319-D0F207EB6807"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface ICompositorDesktopInterop
    {
        void CreateDesktopWindowTarget(IntPtr window, int topmost, out IntPtr target);
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct QueueOptions { public int Size, ThreadType, Apartment; }
    [DllImport("CoreMessaging.dll")]
    private static extern int CreateDispatcherQueueController(QueueOptions options, out IntPtr controller);

    private const double CornerRadius = 22;
    // WPF 的半透明窗口会把传统 Acrylic 扩展到外接矩形。改用不接收输入的底窗，
    // 将系统模糊作为带圆角裁剪的合成图层，主窗由系统保持在它上方。
    private Window? backdrop;
    private bool backdropUnavailable;
    // 主窗与毛玻璃底窗必须始终处于同一置顶层，避免普通窗口插入两者之间导致模糊失效。
    private void ApplyTopmost(bool value)
    {
        Topmost = value;
        if (backdrop != null && backdrop.Topmost != value) backdrop.Topmost = value;
    }

    private void PositionBackdrop()
    {
        if (backdrop == null || !IsVisible) return;
        var origin=PointToScreen(new Point());
        var dpi=VisualTreeHelper.GetDpi(this);
        Desktop.SetBounds(backdrop, new System.Drawing.Rectangle((int)origin.X,(int)origin.Y,
            (int)Math.Round(ActualWidth*dpi.DpiScaleX),(int)Math.Round(ActualHeight*dpi.DpiScaleY)));
    }
    private Compositor? compositor;
    private Windows.UI.Composition.Desktop.DesktopWindowTarget? target;
    private CompositionRoundedRectangleGeometry? shape;
    private Windows.System.DispatcherQueueController? queue;
    private bool SetRoundedGlass(bool enable)
    {
        if (!enable) { backdrop?.Hide(); return false; }
        if (backdropUnavailable || !OperatingSystem.IsWindowsVersionAtLeast(10,0,22000)) return false;
        try
        {
            if (target == null)
            {
                if (Windows.System.DispatcherQueue.GetForCurrentThread() == null)
                {
                    var options = new QueueOptions { Size=Marshal.SizeOf<QueueOptions>(), ThreadType=2, Apartment=2 };
                    Marshal.ThrowExceptionForHR(CreateDispatcherQueueController(options,out var ptr));
                    try { queue=Windows.System.DispatcherQueueController.FromAbi(ptr); }
                    finally { Marshal.Release(ptr); }
                }
                backdrop = new Window { Title="Jot 纸底",WindowStyle=WindowStyle.None,
                    ResizeMode=ResizeMode.NoResize,AllowsTransparency=true,Background=Brushes.Transparent,
                    ShowActivated=false, ShowInTaskbar=false, WindowStartupLocation=WindowStartupLocation.Manual };
                Desktop.ToolWindow(backdrop,true);
                var backgroundHandle=Desktop.Handle(backdrop);
                int enabled=1;
                const int useHostBackdropBrush=17;
                Marshal.ThrowExceptionForHR(DwmSetWindowAttribute(backgroundHandle,useHostBackdropBrush,ref enabled,sizeof(int)));
                compositor=new Compositor();
                compositor.As<ICompositorDesktopInterop>().CreateDesktopWindowTarget(backgroundHandle,0,out var handle);
                try { target=Windows.UI.Composition.Desktop.DesktopWindowTarget.FromAbi(handle); }
                finally { Marshal.Release(handle); }
                var layer=compositor.CreateSpriteVisual();
                layer.Brush=compositor.CreateHostBackdropBrush();
                shape=compositor.CreateRoundedRectangleGeometry();
                layer.Clip=compositor.CreateGeometricClip(shape);
                target.Root=layer;
                Owner=backdrop;
            }
            var dpi=(float)VisualTreeHelper.GetDpi(this).DpiScaleX;
            shape!.CornerRadius=new((float)CornerRadius*dpi);
            target.Root.Size=shape.Size=new System.Numerics.Vector2((float)ActualWidth,(float)ActualHeight)*dpi;
            if (backdrop!.Topmost != Topmost) backdrop.Topmost = Topmost;
            if (!backdrop.IsVisible)
            {
                PositionBackdrop();
                backdrop.Show();
            }
            PositionBackdrop();
            return true;
        }
        catch (Exception e) when (e is COMException or NotSupportedException or InvalidOperationException or
            ArgumentException or UnauthorizedAccessException or TypeLoadException or ExternalException or MissingMethodException)
        {
            // 不支持合成或初始化失败时保留纸色，避免每帧重复创建系统资源。
            backdropUnavailable=true;
            backdrop?.Hide();
            return false;
        }
    }

    private bool glass;
    private readonly SolidColorBrush cover = new();
    private const string Personalize = @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";

    // 旋转期间暂停底窗，用同色纸底衔接原生材质。
    private void SetCover(double opacity, double milliseconds = 0, Action? completed = null)
    {
        var dark = settings["skin"]?.ToString()=="moon" || settings["theme"]?.ToString() switch {
            "dark" => true, "light" => false,
            _ => Registry.GetValue(Personalize,"AppsUseLightTheme",1) is 0
        };
        cover.Color = dark ? Color.FromRgb(40,38,43) : Color.FromRgb(250,248,245);
        double from = cover.Opacity;
        cover.BeginAnimation(Brush.OpacityProperty,null);
        cover.Opacity = opacity;
        if (!SystemParameters.ClientAreaAnimation || milliseconds == 0 || Math.Abs(from-opacity) < .01)
        {
            completed?.Invoke();
            return;
        }
        var fade = new DoubleAnimation(from,opacity,TimeSpan.FromMilliseconds(milliseconds)) { FillBehavior=FillBehavior.Stop };
        if (completed != null) fade.Completed += (_,_) => completed();
        cover.BeginAnimation(Brush.OpacityProperty,fade);
    }

    private void UpdateGlass()
    {
        if (revealing || retracting || closing || !IsVisible) return;
        bool enable = !SystemParameters.HighContrast && settings["reduceTransparency"]?.GetValue<bool>() != true &&
            Registry.GetValue(Personalize,"EnableTransparency",1) is not 0;
        if (enable == glass) return;
        SetGlass(enable);
        SetCover(glass ? 0 : 1,glass ? 100 : 0);
    }

    private void SetGlass(bool enable) => glass = SetRoundedGlass(enable);
}
