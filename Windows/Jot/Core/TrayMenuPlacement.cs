using System;
using System.Drawing;

namespace Jot;

internal static class TrayMenuPlacement
{
    // 输入和返回值均为当前屏幕的物理像素，只缩放设计间距。
    public static Point Locate(Rectangle area, Point cursor, Size menu, double scale)
    {
        int Px(int dip) => (int)Math.Round(dip * scale);
        int x = cursor.X - menu.Width / 2 + Px(14);
        int gap = Px(4);
        // 常驻图标以任务栏上沿为准，折叠区图标则在指针上方留出图标高度。
        int bottom = cursor.Y >= area.Bottom ? area.Bottom - gap : cursor.Y - Px(16);
        int y = bottom - menu.Height;
        if (y < area.Top) y = Math.Max(area.Top + gap, cursor.Y + Px(16));
        return new Point(
            Math.Clamp(x, area.Left, Math.Max(area.Left, area.Right - menu.Width)),
            Math.Clamp(y, area.Top, Math.Max(area.Top, area.Bottom - menu.Height)));
    }
}
