using System;
using System.Drawing;

namespace Jot;

internal enum Edge { Right, Left, Top }

// 保存屏幕和沿边比例。绝对坐标仅在跟桌面交互时使用，支持负坐标副屏和缩放变化。
internal record Dock(Edge Side, double Fraction, string Device)
{
    public static readonly Dock Default = new(Edge.Right, .5, "");

    public static Dock Snap(Rectangle area, Point center, string device)
    {
        var left = Math.Abs(center.X - area.Left);
        var right = Math.Abs(area.Right - center.X);
        var side = Math.Abs(center.Y - area.Top) < Math.Min(left, right)
            ? Edge.Top : left < right ? Edge.Left : Edge.Right;
        double fraction = side == Edge.Top ? (center.X - area.Left) / (double)area.Width
            : (center.Y - area.Top) / (double)area.Height;
        return new(side, Math.Clamp(fraction, 0, 1), device);
    }

    public Point Anchor(Rectangle area, double scale)
    {
        int Along(int length)
        {
            int margin = Math.Min(length / 2, (int)Math.Ceiling(63 * scale));
            return Math.Clamp((int)Math.Round(length * Fraction), margin, length - margin);
        }
        return Side == Edge.Top ? new(area.Left + Along(area.Width), area.Top)
            : new(Side == Edge.Right ? area.Right : area.Left, area.Top + Along(area.Height));
    }

    public Rectangle Place(Rectangle area, double scale, double width, double height)
    {
        var anchor = Anchor(area, scale);
        int gap = (int)Math.Round(20 * scale);
        int w = Math.Min((int)Math.Round(width * scale), area.Width - (Side == Edge.Top ? 0 : gap));
        int h = Math.Min((int)Math.Round(height * scale), area.Height - (Side == Edge.Top ? gap : 0));
        int x = Side switch { Edge.Left => area.Left + gap, Edge.Right => area.Right - gap - w, _ => anchor.X - w / 2 };
        int y = Side == Edge.Top ? area.Top + gap : anchor.Y - h / 2;
        return new(Math.Clamp(x,area.Left,area.Right-w), Math.Clamp(y,area.Top,area.Bottom-h), w, h);
    }
}
