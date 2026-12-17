using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

namespace Jot;

// NotifyIcon 在 Opening 之后还会重新定位。固定这次右击的锚点，避免系统覆盖或显示后跳动。
internal sealed class TrayMenu : ContextMenuStrip
{
    private Point? anchor;

    protected override void OnOpening(System.ComponentModel.CancelEventArgs e)
    {
        base.OnOpening(e);
        if (e.Cancel) return;
        anchor = System.Windows.Forms.Cursor.Position;
        Location = PositionFor(anchor.Value, Size);
    }

    private static Point PositionFor(Point point, Size size)
    {
        var screen = Screen.FromPoint(point);
        return TrayMenuPlacement.Locate(screen.WorkingArea, point, size, Desktop.Scale(screen));
    }

    protected override void SetBoundsCore(int x, int y, int width, int height, BoundsSpecified specified)
    {
        if (anchor is Point point)
        {
            var origin = PositionFor(point, new Size(width, height));
            x = origin.X;
            y = origin.Y;
            specified |= BoundsSpecified.Location;
        }
        base.SetBoundsCore(x, y, width, height, specified);
    }

    protected override void OnClosed(ToolStripDropDownClosedEventArgs e)
    {
        anchor = null;
        base.OnClosed(e);
    }
}

// 沿用系统菜单的键盘导航与辅助功能，按屏幕缩放绘制各行。
internal sealed class TrayItem(string label, string glyph) : ToolStripMenuItem(label)
{
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal string? Hint { get; set; }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);

    public static void StyleMenu(ContextMenuStrip menu)
    {
        bool contrast = SystemInformation.HighContrast;
        bool dark = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
            "AppsUseLightTheme",1) is 0;
        var dpi = menu.DeviceDpi;
        int Px(int size) => (int)Math.Round(size * dpi / 96d);
        menu.ShowImageMargin = false;
        menu.ShowCheckMargin = contrast;
        menu.BackColor = contrast ? SystemColors.Menu : dark ? Color.FromArgb(43,43,46) : Color.FromArgb(251,250,248);
        menu.ForeColor = contrast ? SystemColors.MenuText : dark ? Color.WhiteSmoke : Color.FromArgb(41,40,44);
        menu.Renderer = contrast ? new ToolStripSystemRenderer() : new MenuRenderer(dark);
        menu.Padding = new Padding(0,Px(5),0,Px(5));
        int w = Px(211);
        int h = Math.Max(Px(34),menu.Font.Height+Px(12));
        foreach (ToolStripItem row in menu.Items)
        {
            if (row is TrayItem item)
            {
                var title = TextRenderer.MeasureText(item.Text,menu.Font).Width;
                var hint = TextRenderer.MeasureText(item.Hint,menu.Font).Width;
                w = Math.Max(w,title+hint+Px(65));
            }
        }
        int total = menu.Padding.Vertical;
        foreach (ToolStripItem row in menu.Items)
        {
            row.AutoSize = false;
            row.Size = new Size(w,row is TrayItem ? h : Px(9));
            total += row.Height + row.Margin.Vertical;
        }
        menu.AutoSize = false;
        menu.Size = new Size(w,total);
        if (OperatingSystem.IsWindowsVersionAtLeast(10,0,22000))
        {
            int round=2, theme=dark?1:0;
            DwmSetWindowAttribute(menu.Handle,33,ref round,sizeof(int));
            DwmSetWindowAttribute(menu.Handle,20,ref theme,sizeof(int));
        }
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        if (Owner?.Renderer is not MenuRenderer style) { base.OnPaint(e); return; }
        var g=e.Graphics;
        int Px(int value) => (int)Math.Round(value*g.DpiX/96d);
        var ink=Owner.ForeColor;
        Color muted=style.Dark ? Color.FromArgb(185,184,191) : Color.FromArgb(102,101,110);
        if (Selected)
        {
            using var fill = new SolidBrush(style.Dark ? Color.FromArgb(65,64,70) : Color.FromArgb(235,234,233));
            g.SmoothingMode=SmoothingMode.AntiAlias;
            g.FillRoundedRectangle(fill,new Rectangle(Px(5),0,Width-Px(10),Height),new Size(Px(5),Px(5)));
        }
        using var symbols = new Font(OperatingSystem.IsWindowsVersionAtLeast(10,0,22000) ?
            "Segoe Fluent Icons" : "Segoe MDL2 Assets",Px(15),GraphicsUnit.Pixel);
        const TextFormatFlags flags = TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPadding;
        TextRenderer.DrawText(g,glyph,symbols,new Rectangle(Px(14),0,Px(18),Height),ink,flags | TextFormatFlags.HorizontalCenter);
        var body = new Rectangle(Px(42),0,Width-Px(58),Height);
        TextRenderer.DrawText(g,Text,Font,body,ink,flags);
        if (Checked)
            TextRenderer.DrawText(g,"\uE73E",symbols,body,ink,flags | TextFormatFlags.Right);
        else if (!string.IsNullOrEmpty(Hint))
        {
            using var hint = new Font("Segoe UI",Px(12),GraphicsUnit.Pixel);
            TextRenderer.DrawText(g,Hint,hint,body,muted,flags | TextFormatFlags.Right);
        }
    }

    private sealed class MenuRenderer(bool dark) : ToolStripRenderer
    {
        public bool Dark => dark;
        protected override void OnRenderToolStripBackground(ToolStripRenderEventArgs e) => e.Graphics.Clear(e.BackColor);
        protected override void OnRenderSeparator(ToolStripSeparatorRenderEventArgs e)
        {
            int margin=(int)Math.Round(14*e.Graphics.DpiX/96);
            using var pen=new Pen(Dark ? Color.FromArgb(72,72,76) : Color.FromArgb(224,223,222));
            e.Graphics.DrawLine(pen,margin,e.Item.Height/2,e.Item.Width-margin,e.Item.Height/2);
        }
    }
}
