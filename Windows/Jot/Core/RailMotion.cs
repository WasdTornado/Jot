using System;
using System.Drawing;

namespace Jot;

// 坐标指向七点重心的屏幕像素位置，直条时即第四点。
internal readonly record struct RailPose(double X, double Y, double Angle)
{
    public static RailPose AtDock(Dock dock, Rectangle area, double scale, bool editing)
    {
        var a = dock.Anchor(area, scale);
        var inset = (editing ? 7 : 5.5) * scale;
        return dock.Side switch {
            Edge.Top => new(a.X, a.Y + inset, -90),
            Edge.Left => new(a.X + inset, a.Y, 0),
            _ => new(a.X - inset, a.Y, 0)
        };
    }

    // 普通便签随圆点平移，在屏幕边缘限制窗口范围。转向时过渡到新边的停靠位置。
    public Rectangle Follow(Dock source, Rectangle area, double scale, double width, double height,
        Dock? target = null, double progress = 0)
    {
        var rect = source.Place(area, scale, width, height);
        var origin = AtDock(source, area, scale, true);
        bool top = source.Side == Edge.Top;
        int x = top ? (int)Math.Round(X) - rect.Width / 2 : rect.X + (int)Math.Round(X - origin.X);
        int y = top ? rect.Y + (int)Math.Round(Y - origin.Y) : (int)Math.Round(Y) - rect.Height / 2;
        rect.X = Math.Clamp(x, area.Left, area.Right - rect.Width);
        rect.Y = Math.Clamp(y, area.Top, area.Bottom - rect.Height);
        if (target == null) return rect;
        var end = target.Place(area, scale, width, height);
        int Mix(int a, int b) => (int)Math.Round(a + (b - a) * progress);
        return new(Mix(rect.X, end.X), Mix(rect.Y, end.Y), Mix(rect.Width, end.Width), Mix(rect.Height, end.Height));
    }
}

internal sealed record RailSnap(RailPose Start, RailPose End, Dock Target, double Duration, double Bend)
{
    public static RailSnap Release(RailPose start, Rectangle area, double scale, string device, bool editing, double bend = 0)
    {
        var center = new Point((int)Math.Round(start.X), (int)Math.Round(start.Y));
        var target = Dock.Snap(area, center, device);
        var end = RailPose.AtDock(target, area, scale, editing);
        var distance = double.Hypot(end.X - start.X, end.Y - start.Y) / scale;
        // 沿边微调时条带可能已经到位，不为亚像素差距占用一整段吸附时间。
        if (bend == 0 && start.Angle == end.Angle && distance <= scale)
            return new(start, end, target, 0, 0);
        return new(start, end, target, bend>0 ? 340 : Math.Clamp(205 + distance * .22, 220, 320),bend);
    }

    public double Progress(double milliseconds, bool reduce = false)
    {
        var t = reduce || Duration == 0 ? 1 : Math.Clamp(milliseconds/Duration,0,1);
        return Bend>0 ? t*t*(3-2*t) : 1 - Math.Pow(1-t,3);
    }

    public double CurlAt(double milliseconds)
    {
        if (Bend == 0) return 0;
        var t = Math.Clamp(milliseconds/Duration,0,1);
        return Bend*(1-(.55*t+.45*t*t*(3-2*t)));
    }

    public RailPose At(double progress)
    {
        double Mix(double a, double b) => a + (b - a) * progress;
        return new(Mix(Start.X, End.X), Mix(Start.Y, End.Y), Mix(Start.Angle, End.Angle));
    }
}
