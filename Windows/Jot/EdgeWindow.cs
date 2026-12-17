using System;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Interop;
using System.Windows.Threading;
using Forms = System.Windows.Forms;
using Screen = System.Windows.Forms.Screen;

namespace Jot;

internal record Page(string Id, string Name, string Color);
internal sealed partial class EdgeWindow : Window
{
    private readonly Page[] pages;
    private readonly Brush[] colors;
    private readonly Func<int,string> pageName;
    private readonly Action<int,Pose> open;
    private readonly EdgeMotion motion = new();
    private readonly Stopwatch watch = Stopwatch.StartNew();
    private readonly DispatcherTimer leave = new() { Interval = TimeSpan.FromMilliseconds(55) };
    private double Time => watch.Elapsed.TotalMilliseconds;
    private bool listening;
    private bool cancelled;
    private readonly DispatcherTimer tracking = new(DispatcherPriority.Input) { Interval = TimeSpan.FromMilliseconds(12) };
    private readonly Action<Screen,RailPose,Dock?,double> move;
    private RailSnap? snap;
    private Screen? destination;
    private double snapAt;
    private RailPose? moving, pickup;
    public RailSkin Skin { get; set; }
    private double bend, lastDrag, closedAt, pulse, landedAt, landing;
    private System.Drawing.Point press;
    private Dock dock = Dock.Default;
    private System.Drawing.Rectangle bounds;
    private Point origin;
    private int pressed = -1;
    private bool dragging;
    private double distance, grab;
    public bool Tracking => tracking.IsEnabled || snap != null;
    private double expand, initial, expandedAt;
    private static readonly Brush Paper = new SolidColorBrush(Color.FromArgb(246,255,253,251));
    private static readonly Brush Ink = new SolidColorBrush(Color.FromRgb(82,71,84));

    public EdgeWindow(Page[] pages, Func<int,string> pageName, Action<int,Pose> open, Action<Screen,RailPose,Dock?,double> move)
    {
        this.pages = pages;
        this.pageName = pageName;
        this.open = open;
        this.move = move;
        colors = pages.Select(page => (Brush)new BrushConverter().ConvertFromString(page.Color)!).ToArray();
        Title = "Jot 贴边便签";
        WindowStyle = WindowStyle.None;
        AllowsTransparency = true;
        Background = null;
        ResizeMode = ResizeMode.NoResize;
        ShowInTaskbar = ShowActivated = false;
        Topmost = true;
        Width = 98; Height = 356;
        Cursor = Cursors.Hand;
        SourceInitialized += (_,_) => {
            Desktop.ToolWindow(this, true);
            HwndSource.FromHwnd(Desktop.Handle(this)).AddHook((IntPtr h, int msg, IntPtr w, IntPtr l, ref bool handled) => {
                if (msg == 0x21) { handled = true; return 3; }
                return 0;
            });
        };
        MouseMove += (_,e) => {
            leave.Stop();
            if (tracking.IsEnabled && !dragging) { Track(); return; }
            if (cancelled || Tracking) return;
            int index = Hit(e.GetPosition(this));
            if (index >= 0) PointAt(index);
        };
        MouseLeave += (_,_) => { cancelled = false; if (!dragging) leave.Start(); };
        leave.Tick += (_,_) => { leave.Stop(); PointAt(-1); };
        // 非激活窗口在移出边界后未必收到抬键。只在按住时跟踪，跨显示器也能结束拖动。
        MouseLeftButtonDown += (_,e) => {
            if (tracking.IsEnabled) return;
            var local = e.GetPosition(this);
            var offset = local - origin;
            if (snap != null && moving is RailPose frame)
            {
                // 抓住正在回吸的条带，立即暂停旧动画。拖出后接管，单击则完成原停靠。
                CompositionTarget.Rendering -= SnapFrame;
                grab = new RailCurve(bend,dock.Side).GrabAt(offset.X,offset.Y,frame.Angle);
                pressed = Math.Clamp(EdgeMotion.Index(grab,1),0,6);
                pickup = frame;
            }
            else
            {
                pressed = Hit(local);
                if (pressed < 0) return;
                grab = Math.Clamp(dock.Side == Edge.Top ? offset.X : offset.Y,-63,63);
            }
            EndBounce();
            leave.Stop();
            var down = PointToScreen(local);
            press = new((int)Math.Round(down.X),(int)Math.Round(down.Y));
            distance = 5 * VisualTreeHelper.GetDpi(this).DpiScaleX;
            dragging = false;
            lastDrag = Time;
            tracking.Start();
        };
        tracking.Tick += (_,_) => Track();
        MouseLeftButtonUp += (_,_) => Track(true);
        IsVisibleChanged += (_,_) => { if (!IsVisible) { EndBounce(); StopTracking(); Fold(); } };
    }

    private void Track(bool released = false)
    {
        if (!tracking.IsEnabled) return;
        var pos = Forms.Cursor.Position;
        bool up = released || Desktop.GetAsyncKeyState(1) >= 0;
        if (!dragging && (Math.Abs(pos.X - press.X) > distance || Math.Abs(pos.Y - press.Y) > distance))
        {
            dragging = true;
            if (snap != null)
            {
                dock = snap.Target;
                snap = null;
                destination = null;
            }
            Fold();
        }
        if (dragging)
        {
            var screen = Screen.FromPoint(pos);
            var scale = Desktop.Scale(screen);
            double now = Time;
            double away = dock.Side == Edge.Top ? Math.Abs(pos.Y-press.Y) : Math.Abs(pos.X-press.X);
            double goal = RailCurve.Curl(away/scale);
            bool animate = SystemParameters.ClientAreaAnimation;
            double curl = animate ? RailCurve.Advance(bend,goal,Math.Min(32,now-lastDrag)) : goal;
            lastDrag = now;
            if (curl==1 && bend<1) closedAt=now;
            double squash = animate && curl==1 ? .18*RailCurve.Spring(now-closedAt) : 0;
            var curve = new RailCurve(curl,dock.Side);
            var held = curve.Hold(pos,scale,grab,screen.WorkingArea);
            if (pickup is RailPose start)
            {
                // 接手转向中的圆环时先跟随指针平移，再平滑过渡到新边的方向。
                double dx=pos.X-press.X, dy=pos.Y-press.Y;
                double t=Math.Min(1, double.Hypot(dx,dy)/(40*scale));
                held = curve.Fit(new RailPose(
                    double.Lerp(start.X+dx,held.X,t), double.Lerp(start.Y+dy,held.Y,t),
                    double.Lerp(start.Angle,held.Angle,t)),screen.WorkingArea,scale);
                if (t>=1) pickup=null;
            }
            if (moving != held || bend!=curl) move(screen,curve.NoteAnchor(held,scale),null,0);
            MoveRail(held,scale,curl,squash);
            if (!up) return;
            // 整次拖动只在松手时选边。把吸附阶段也纳入跟踪，避免定时刷新拉回旧位置。
            pickup = null;
            snap = RailSnap.Release(held, screen.WorkingArea, scale, screen.DeviceName, false, bend);
            destination = screen;
            tracking.Stop();
            snapAt = Time;
            CompositionTarget.Rendering += SnapFrame;
            SnapFrame(this, EventArgs.Empty);
        }
        else if (up)
        {
            tracking.Stop();
            if (snap is { } path && destination is { } screen)
            {
                StopTracking();
                Attach(screen,path.Target);
                move(screen,path.End,path.Target,1);
            }
            var pose = Pose.At(pressed, motion.Visible == pressed ? motion.Amount : 0);
            // 主窗已打开时无需再做展开动画。收回纸角，避免遮住刚选中的正文。
            Fold();
            open(pressed, pose);
            cancelled = true;
        }
    }

    private void MoveRail(RailPose pose, double scale, double curl, double squash)
    {
        // 使用固定尺寸的透明窗口，转向时只旋转条带，避免逐帧调整窗口大小。
        int half = (int)Math.Round(72 * scale);
        var rect = new System.Drawing.Rectangle((int)Math.Round(pose.X) - half,
            (int)Math.Round(pose.Y) - half, half * 2, half * 2);
        bool redraw = moving?.Angle != pose.Angle || rect.Size != bounds.Size || bend!=curl || pulse!=squash;
        bend=curl;
        pulse=squash;
        moving = pose;
        origin = new Point(half / scale, half / scale);
        if (bounds != rect) Desktop.SetBounds(this, rect);
        bounds = rect;
        if (redraw) InvalidateVisual();
    }

    private void SnapFrame(object? sender, EventArgs e)
    {
        if (tracking.IsEnabled || snap is not { } path || destination is not { } screen) return;
        double elapsed=Time-snapAt;
        double p = path.Progress(elapsed, !SystemParameters.ClientAreaAnimation);
        double scale=Desktop.Scale(screen);
        var startAnchor = new RailCurve(path.Bend,dock.Side).NoteAnchor(path.Start,scale);
        if (p < 1)
        {
            double curl=path.CurlAt(elapsed);
            var pose=new RailCurve(curl,dock.Side).Fit(path.At(p),screen.WorkingArea,scale);
            MoveRail(pose,scale,curl,0);
        }
        else
        {
            StopTracking();
            Attach(screen, path.Target);
            if (SystemParameters.ClientAreaAnimation && path.Bend>0)
            {
                landing=path.Bend;
                landedAt=Time;
                CompositionTarget.Rendering += Bounce;
            }
        }
        move(screen, startAnchor, path.Target, p);
    }

    // 吸附已经结束，回弹只改变外观，不移动窗口、不延迟下一次按键。
    private void Bounce(object? sender, EventArgs e)
    {
        double elapsed=Time-landedAt;
        if (elapsed>=210) { EndBounce(); return; }
        pulse=.21*landing*RailCurve.Spring(elapsed);
        InvalidateVisual();
    }

    private void EndBounce()
    {
        CompositionTarget.Rendering -= Bounce;
        pulse=0;
        InvalidateVisual();
    }

    private void StopTracking()
    {
        tracking.Stop();
        CompositionTarget.Rendering -= SnapFrame;
        snap = null;
        destination = null;
        moving = pickup = null;
        pulse=bend=0;
        dragging = false;
    }

    public void Attach(Screen screen, Dock position)
    {
        var area = screen.WorkingArea;
        double scale = Desktop.Scale(screen);
        var a = position.Anchor(area, scale);
        bool top = position.Side == Edge.Top;
        int w = (int)Math.Round((top ? 356 : 98) * scale);
        int h = (int)Math.Round((top ? 98 : 356) * scale);
        int x = top ? a.X - w/2 : position.Side == Edge.Right ? area.Right - w : area.Left;
        int y = top ? area.Top : a.Y - h/2;
        var next = new System.Drawing.Rectangle(Math.Clamp(x,area.Left,Math.Max(area.Left,area.Right-w)),
            Math.Clamp(y,area.Top,Math.Max(area.Top,area.Bottom-h)),w,h);
        if (!IsVisible || bounds != next || dock != position)
        {
            dock = position;
            bounds = next;
            origin = new Point((a.X-next.X)/scale, (a.Y-next.Y)/scale);
            Width = w/scale; Height = h/scale;
            Desktop.SetBounds(this, next);
            InvalidateVisual();
        }
        if (!IsVisible) Show();
    }

    private int Hit(Point p)
    {
        var offset = p - origin;
        double along = dock.Side == Edge.Top ? offset.X : offset.Y;
        double across = dock.Side == Edge.Top ? offset.Y : Math.Abs(offset.X);
        if (across <= 16 && along >= -63 && along < 63) return EdgeMotion.Index(along, 1);
        return motion.Target == motion.Visible ? motion.Visible : -1;
    }

    private void PointAt(int index)
    {
        if (index == motion.Target || (dragging && Tracking)) return;
        initial = expand;
        expandedAt = Time;
        motion.Point(index, Time, !SystemParameters.ClientAreaAnimation);
        if (!listening) { CompositionTarget.Rendering += Tick; listening = true; }
        InvalidateVisual();
    }

    private void Fold()
    {
        leave.Stop();
        cancelled = false;
        motion.Point(-1, Time, true);
        expand = 0;
        CompositionTarget.Rendering -= Tick;
        listening = false;
        InvalidateVisual();
    }

    private void Tick(object? sender, EventArgs e)
    {
        if (motion.Target >= 0 && Desktop.GetAsyncKeyState(0x1B) < 0)
        {
            cancelled = true; PointAt(-1);
        }
        var t = SystemParameters.ClientAreaAnimation ? Math.Min(1, (Time - expandedAt) / 170) : 1;
        expand = initial + ((motion.Target < 0 ? 0 : 1) - initial) * (1 - Math.Pow(1 - t, 4));
        // 面板达到稳态后不再请求绘制。
        if (motion.Moving || t < 1 || expand != initial)
        {
            motion.Advance(Time);
            InvalidateVisual();
            if (t == 1) initial = expand;
        }
        if (motion.Visible < 0 && t == 1) Fold();
    }

    private void Label(DrawingContext dc, string text, Brush brush, double x, double y, double size)
    {
        var line = new FormattedText(text, CultureInfo.CurrentCulture, FlowDirection.LeftToRight,
            new Typeface("Microsoft YaHei UI"), size, brush, VisualTreeHelper.GetDpi(this).PixelsPerDip)
            { MaxTextWidth = 52, MaxLineCount = 1, Trimming = TextTrimming.CharacterEllipsis };
        dc.DrawText(line, new Point(x, y));
    }

    protected override void OnRender(DrawingContext dc)
    {
        base.OnRender(dc);
        dc.PushTransform(new TranslateTransform(origin.X, origin.Y));
        if (moving is RailPose rail)
        {
            dc.PushTransform(new RotateTransform(rail.Angle));
            dc.PushTransform(new ScaleTransform(1-pulse,1+ .66*pulse));
            DrawCurve(dc);
            dc.Pop();
            dc.Pop(); dc.Pop();
            return;
        }
        // 把参考稿右侧坐标系映射到左侧或上方，页码和文字另行转正。
        if (dock.Side == Edge.Top) dc.PushTransform(new RotateTransform(-90));
        else dc.PushTransform(new ScaleTransform(dock.Side == Edge.Left ? -1 : 1, 1));
        // 完全透明的像素留给下层程序，只有固定窄条使用近透明命中底。
        dc.DrawRectangle(new SolidColorBrush(Color.FromArgb(1,0,0,0)), null, new Rect(-16,-63,16,126));
        int index = motion.Visible;
        if (index >= 0 && motion.Amount > 0)
        {
            var pose = motion.Pose;
            dc.PushTransform(new TranslateTransform(pose.X,pose.Y));
            dc.PushTransform(new RotateTransform(pose.Angle));
            dc.PushOpacity(Math.Min(1, motion.Amount * 2.5));
            dc.DrawRoundedRectangle(Paper, new Pen(new SolidColorBrush(Color.FromArgb(55,70,64,78)),.8), new Rect(0,0,192,175),16,16);
            dc.DrawRoundedRectangle(new LinearGradientBrush(((SolidColorBrush)colors[index]).Color, Colors.Transparent, 55) { Opacity = .08 },
                null, new Rect(0,0,192,175),16,16);
            dc.DrawEllipse(colors[index], null, new Point(17,20),5,5);
            dc.DrawEllipse(null, new Pen(colors[index],1.5), new Point(17,20),7.25,7.25);
            if (dock.Side == Edge.Left)
            {
                dc.PushTransform(new ScaleTransform(-1,1));
                Label(dc, $"0{index+1}", colors[index],-46,11.5,11.5);
                Label(dc, pageName(index), Ink,-42,34,13);
            }
            else if (dock.Side == Edge.Top)
            {
                dc.PushTransform(new RotateTransform(90));
                Label(dc, $"0{index+1}", colors[index],34,-25,11.5);
                Label(dc, pageName(index), Ink,11,-45,13);
            }
            else
            {
                dc.PushTransform(Transform.Identity);
                Label(dc, $"0{index+1}", colors[index],29,11.5,11.5);
                Label(dc, pageName(index), Ink,10,34,13);
            }
            dc.Pop();
            dc.Pop(); dc.Pop(); dc.Pop();
        }
        double spread = expand;
        dc.PushTransform(new ScaleTransform(1-pulse,1+ .66*pulse));
        DrawRail(dc, new Rect(-11-3*spread,-63,26,126), -5.5-1.5*spread, 10);
        dc.Pop();
        dc.Pop(); dc.Pop();
    }

    private void DrawRail(DrawingContext dc, Rect strip, double x, double rounding)
    {
        dc.DrawRoundedRectangle(new LinearGradientBrush(Color.FromArgb(246,255,254,251),Color.FromArgb(220,255,253,251),5),
            new Pen(new SolidColorBrush(Color.FromArgb(52,62,61,70)),.7), strip, rounding, rounding);
        for (int i=0; i<pages.Length; i++)
        {
            var center = new Point(x, (i-3)*18);
            var active = i == motion.Target;
            if (active) dc.DrawEllipse(Paper,new Pen(colors[i],1.2),center,4.6,4.6);
            var radius = active ? 2.95 : 2.5;
            dc.DrawEllipse(colors[i],null,center,radius,radius);
        }
    }
}
