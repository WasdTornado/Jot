using System;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Windows.Threading;
using Forms = System.Windows.Forms;

namespace Jot;

// 与 QuickPanels.swift 的 StripLayout 共用设计尺寸。外边距只用于透明窗口的投影。
internal sealed class FoldWindow : Window
{
    private const int MarginSize=14, PanelWidth=310, StripHeight=46, CardHeight=130;
    public const int StripRadius=15;
    private readonly Popup preview = new() { AllowsTransparency=true, Placement=PlacementMode.Bottom,
        VerticalOffset=5-2*MarginSize, StaysOpen=true };
    private readonly DispatcherTimer hover = new() { Interval=TimeSpan.FromMilliseconds(180) };
    private readonly DispatcherTimer leave = new() { Interval=TimeSpan.FromMilliseconds(160) };
    private readonly Border[] rings = new Border[7];
    private readonly TextBlock title = new() { FontSize=13, FontWeight=FontWeights.SemiBold, TextTrimming=TextTrimming.CharacterEllipsis };
    private readonly TextBlock count = new() { FontSize=11, Margin=new(7,0,0,0) };
    private readonly Grid summary = new();
    private readonly Brush ink, secondary, paper;
    private readonly FoldPreview[] snapshots;
    private readonly Func<int,string> name;
    private readonly Func<int,FoldPreview> load;
    private readonly Action<int,long,int,Guid> toggle;
    private Guid? pending;
    private int pendingPage;
    private long lastToggle;
    private readonly bool dark;
    private readonly ImageSource? artwork;
    private int selected, down = -1;
    private System.Drawing.Point start;
    private Point origin, initial;
    private bool moved, waitForExit;
    private long wheelTime;

    public FoldWindow(Page[] pages, Func<int,string> name, Func<int,FoldPreview> load,
        Action<int> expand, Action<int,long,int,Guid> toggle, bool dark, string? image)
    {
        this.name=name; this.dark=dark;
        this.load=load; this.toggle=toggle;
        snapshots=Enumerable.Range(0,7).Select(ReadPage).ToArray();
        if (image != null && File.Exists(image))
        {
            try { artwork=BitmapFrame.Create(new Uri(image),BitmapCreateOptions.IgnoreColorProfile,BitmapCacheOption.OnLoad); }
            catch (Exception e) when (e is IOException or NotSupportedException or ArgumentException) { }
        }
        Title="Jot 极简折叠";
        WindowStyle=WindowStyle.None;
        ResizeMode=ResizeMode.NoResize;
        WindowStartupLocation=WindowStartupLocation.Manual;
        ShowInTaskbar=ShowActivated=false;
        AllowsTransparency=Topmost=true;
        Background=Brushes.Transparent;
        Width=PanelWidth+2*MarginSize; Height=StripHeight+2*MarginSize;
        FontFamily=new FontFamily("Segoe UI, Microsoft YaHei UI");
        ink=Brush(dark?"#F8F7F5":"#26242A");
        secondary=Brush(dark?"#C4C3C8":"#706D72");
        paper=Brush(dark?"#27272A":"#F7F6F6");
        var row = new Grid { Margin=new(13,0,8,0), Background=Brushes.Transparent, Cursor=Cursors.Hand };
        var dots = new StackPanel { Orientation=Orientation.Horizontal, HorizontalAlignment=HorizontalAlignment.Left };
        for (int i=0;i<7;i++)
        {
            var dot=new Ellipse { Width=10, Height=10, Stroke=Brush(pages[i].Color), StrokeThickness=1 };
            var ring=new Border { Child=dot, Width=16.8, Height=16.8, CornerRadius=new(9), BorderThickness=new(1.4) };
            rings[i]=ring;
            var cell=new Grid { Width=19, Height=32, Background=Brushes.Transparent, Cursor=Cursors.Hand };
            cell.Children.Add(ring);
            AutomationProperties.SetName(cell,name(i));
            dots.Children.Add(cell);
        }
        row.Children.Add(dots);
        var label=new Grid { Margin=new(140,0,31,0), VerticalAlignment=VerticalAlignment.Center };
        label.ColumnDefinitions.Add(new() {Width=new GridLength(1,GridUnitType.Auto), MaxWidth=57});
        label.ColumnDefinitions.Add(new() {Width=new GridLength(1,GridUnitType.Star)});
        title.Foreground=ink; count.Foreground=secondary;
        title.VerticalAlignment=count.VerticalAlignment=VerticalAlignment.Center;
        Grid.SetColumn(count,1);
        label.Children.Add(title); label.Children.Add(count);
        row.Children.Add(label);
        var arrow=new System.Windows.Shapes.Path { Stroke=ink, StrokeThickness=1.4,
            StrokeStartLineCap=PenLineCap.Round, StrokeEndLineCap=PenLineCap.Round, StrokeLineJoin=PenLineJoin.Round,
            Width=12.6, Height=12.6, Stretch=Stretch.Uniform, Data=Geometry.Parse("M4,11 V4 H11 M4,4 L20,20 M13,20 H20 V13"),
            HorizontalAlignment=HorizontalAlignment.Center, VerticalAlignment=VerticalAlignment.Center };
        var button=new Grid { Width=24, Height=24, HorizontalAlignment=HorizontalAlignment.Right,
            Background=Brushes.Transparent, Cursor=Cursors.Hand };
        button.Children.Add(arrow);
        AutomationProperties.SetName(button,"展开便签");
        row.Children.Add(button);
        Content=PanelBody(row,StripHeight,StripRadius);
        Desktop.ToolWindow(this,true);
        var card=PanelBody(summary,CardHeight,19);
        preview.PlacementTarget=this;
        preview.Child=card;
        hover.Tick+=(_,_)=>{
            hover.Stop();
            if (!IsVisible || !IsMouseOver || IsMouseCaptured || waitForExit) return;
            preview.IsOpen=true;
            Reveal(card);
        };
        leave.Tick+=(_,_)=>{
            leave.Stop();
            if (!IsMouseOver && !card.IsMouseOver) preview.IsOpen=false;
        };
        MouseEnter+=(_,_)=>{ leave.Stop(); if(!preview.IsOpen && !waitForExit) hover.Start(); };
        MouseLeave+=(_,_)=>{ hover.Stop(); leave.Start(); waitForExit=false; };
        card.MouseEnter+=(_,_)=>leave.Stop();
        card.MouseLeave+=(_,_)=>leave.Start();
        MouseWheel+=Wheel; card.MouseWheel+=Wheel;
        MouseLeftButtonDown+=(_,e)=>{
            hover.Stop();
            start=Forms.Cursor.Position;
            origin=PointToScreen(new Point());
            moved=false; down=Hit(e.GetPosition(this));
            CaptureMouse();
            if (down<0) { Cursor=Cursors.SizeAll; ForceCursor=true; }
        };
        LostMouseCapture+=(_,_)=>{ ForceCursor=false; Cursor=null; };
        MouseMove+=(_,e)=>{
            if (!IsMouseCaptured)
            {
                var p=e.GetPosition(this);
                int i=(int)Math.Floor((p.X-MarginSize-13)/19);
                if (!waitForExit && i>=0 && i<7 && Math.Abs(p.Y-Height/2)<16 && i!=selected) Select(i);
                return;
            }
            MoveStrip();
        };
        MouseLeftButtonUp+=(_,e)=>{
            if (!IsMouseCaptured) return;
            MoveStrip();
            ReleaseMouseCapture();
            if (!moved && down>=0 && down==Hit(e.GetPosition(this))) expand(down<7?down:selected);
        };
        IsVisibleChanged+=(_,_)=>{ if(!IsVisible) { hover.Stop(); leave.Stop(); preview.IsOpen=false; } };
    }

    private static SolidColorBrush Brush(string color) => new((Color)ColorConverter.ConvertFromString(color));

    private Grid PanelBody(UIElement child,int height,int corner)
    {
        var panel=new Grid { Width=PanelWidth, Height=height, Background=paper,
            Clip=new RectangleGeometry(new Rect(0,0,PanelWidth,height),corner,corner) };
        if (artwork!=null) panel.Children.Add(new Image { Source=artwork, Stretch=Stretch.UniformToFill, Opacity=dark?.15:.4 });
        panel.Children.Add(child);
        var frame=new Grid { Width=Width, Height=height+2*MarginSize };
        frame.Children.Add(new Border { Width=PanelWidth, Height=height, Background=paper, CornerRadius=new(corner),
            Effect=new DropShadowEffect { BlurRadius=13, ShadowDepth=3, Direction=270, Opacity=dark?.42:.21 } });
        frame.Children.Add(panel);
        return frame;
    }

    private static void Reveal(UIElement panel)
    {
        if (!SystemParameters.ClientAreaAnimation) return;
        var slide=new TranslateTransform();
        panel.RenderTransform=slide;
        DoubleAnimation Ease(double start,double end) => new(start,end,TimeSpan.FromMilliseconds(170))
            { EasingFunction=new QuadraticEase { EasingMode=EasingMode.EaseOut } };
        panel.BeginAnimation(OpacityProperty,Ease(0,1));
        slide.BeginAnimation(TranslateTransform.YProperty,Ease(-6,0));
    }

    private void Wheel(object sender,MouseWheelEventArgs e)
    {
        e.Handled=true;
        if (IsMouseCaptured || e.Delta==0 || Environment.TickCount64-wheelTime<180) return;
        wheelTime=Environment.TickCount64;
        Select((selected+(e.Delta<0?1:6))%7);
    }

    private void MoveStrip()
    {
        var cursor=Forms.Cursor.Position;
        var dx=cursor.X-start.X; var dy=cursor.Y-start.Y;
        double scale=Desktop.Scale(Desktop.Current);
        if (!moved && Math.Sqrt(dx*dx+dy*dy)<4*scale) return;
        moved=waitForExit=true;
        Cursor=Cursors.SizeAll; ForceCursor=true;
        preview.IsOpen=false;
        Desktop.Place(this,Desktop.Current,origin.X+dx+Width*scale,origin.Y+dy+Height*scale/2);
    }

    private static int Hit(Point p)
    {
        double x=p.X-MarginSize, y=p.Y-MarginSize-StripHeight/2;
        int i=(int)Math.Floor((x-13)/19);
        double dx=x-13-(i+.5)*19;
        if (i>=0 && i<7 && dx*dx+y*y<=64) return i;
        return x>=278 && x<=302 && Math.Abs(y)<=12 ? 7 : -1;
    }

    private FoldPreview ReadPage(int index)
    {
        try { return load(index); }
        catch (Exception) { return new FoldPreview("暂时无法读取",[]); }
    }

    public void Refresh(Guid request)
    {
        // 只刷新发起勾选的那一页。等待期间允许滚轮翻页，旧窗口的回执不能覆盖新窗口。
        if (request!=pending) return;
        pending=null;
        snapshots[pendingPage]=ReadPage(pendingPage);
        if (selected==pendingPage) Select(selected);
    }

    private void Select(int index)
    {
        selected=index;
        for(int i=0;i<rings.Length;i++)
        {
            var dot=(Ellipse)rings[i].Child;
            rings[i].BorderBrush=i==index?dot.Stroke:Brushes.Transparent;
            dot.Fill=i==index?dot.Stroke:new SolidColorBrush(((SolidColorBrush)dot.Stroke).Color){ Opacity=.16 };
        }
        var page=snapshots[index];
        title.Text=name(index);
        count.Text=page.Remaining+" 项待办";
        var stack=new StackPanel { Margin=new(18,13,18,0), VerticalAlignment=VerticalAlignment.Top };
        stack.Children.Add(new TextBlock { Text=page.Title, FontWeight=FontWeights.SemiBold, Foreground=ink,
            TextTrimming=TextTrimming.CharacterEllipsis, FontSize=15, LineHeight=24, LineStackingStrategy=LineStackingStrategy.BlockLineHeight, Margin=new(0,0,0,6) });
        for (int i=0;i<page.Lines.Length;i++)
        {
            var label = new TextBlock { Text=page.Lines[i], FontSize=13, Foreground=secondary,
                VerticalAlignment=VerticalAlignment.Center, TextTrimming=TextTrimming.CharacterEllipsis };
            if (i>=page.Indices.Length) { stack.Children.Add(label); continue; }
            int task=page.Indices[i];
            var row=new Grid { Height=24, Background=Brushes.Transparent, Cursor=Cursors.Hand };
            var circle=new Ellipse { Width=11, Height=11, Stroke=secondary, StrokeThickness=1,
                HorizontalAlignment=HorizontalAlignment.Left, VerticalAlignment=VerticalAlignment.Center };
            label.Margin=new(19,0,0,0);
            row.Children.Add(circle); row.Children.Add(label);
            AutomationProperties.SetName(row,"完成待办 "+label.Text);
            row.MouseEnter+=(_,_)=>label.Foreground=ink;
            row.MouseLeave+=(_,_)=>label.Foreground=secondary;
            row.MouseLeftButtonDown+=(_,e)=>{
                e.Handled=true;
                if (e.ClickCount==1 && pending==null) row.CaptureMouse();
            };
            row.MouseLeftButtonUp+=(_,e)=>{
                if (!row.IsMouseCaptured) return;
                row.ReleaseMouseCapture();
                // 列表刷新后下一行会上移，双击不能顺带勾掉下一条。
                if (!row.IsMouseOver || !IsHitTestVisible || pending!=null || selected!=index ||
                    Environment.TickCount64-lastToggle<250) return;
                lastToggle=Environment.TickCount64;
                pendingPage=index;
                pending=Guid.NewGuid();
                circle.Fill=secondary;
                toggle(index,page.Revision,task,pending.Value);
            };
            stack.Children.Add(row);
        }
        summary.Children.Clear();
        summary.Children.Add(stack);
    }

    public Rect BoundsIn(Window editor)
    {
        var start=editor.PointFromScreen(PointToScreen(new Point(MarginSize,MarginSize)));
        var end=editor.PointFromScreen(PointToScreen(new Point(MarginSize+PanelWidth,MarginSize+StripHeight)));
        return new Rect(start,end);
    }

    public void Transfer(UIElement editor, bool opening, TimeSpan duration)
    {
        IsHitTestVisible=false;
        hover.Stop();
        leave.Stop();
        var panel=(UIElement)Content;
        var fromPanel=panel.Opacity;
        var fromEditor=editor.Opacity;
        editor.BeginAnimation(OpacityProperty,null);
        panel.BeginAnimation(OpacityProperty,null);
        if (duration==TimeSpan.Zero) return;

        // 裁剪区域一直保留不透明纸底，只交替显隐上面的两组控件，避免两排圆点重叠。
        void Fade(UIElement layer, double from, double to, double start, double end)
        {
            layer.BeginAnimation(OpacityProperty,new DoubleAnimationUsingKeyFrames { KeyFrames = {
                new LinearDoubleKeyFrame(from,TimeSpan.Zero),
                new LinearDoubleKeyFrame(from,duration*start),
                new SplineDoubleKeyFrame(to,duration*end,new KeySpline(.28,0,.45,1))
            }});
        }
        if (opening)
        {
            Fade(panel,fromPanel,0,.10,.42);
            Fade(editor,fromEditor,1,.30,.65);
            if (preview.IsOpen) Fade(preview.Child,preview.Child.Opacity,0,0,.30);
        }
        else
        {
            Fade(editor,fromEditor,0,.35,.65);
            Fade(panel,fromPanel,1,.56,.88);
        }
    }

    public void CompleteTransfer(bool opening)
    {
        if (opening) { Hide(); return; }
        var panel=(UIElement)Content;
        panel.Opacity=1;
        panel.BeginAnimation(OpacityProperty,null);
        IsHitTestVisible=true;
    }

    public Point Anchor => PointToScreen(new(Width/2,MarginSize));
    public bool Relocated => (Anchor-initial).Length>9*System.Windows.Media.VisualTreeHelper.GetDpi(this).DpiScaleX;

    public void Fold(Point anchor,int index)
    {
        Select(index);
        var screen=Forms.Screen.FromPoint(new((int)anchor.X,(int)anchor.Y));
        double scale=Desktop.Scale(screen);
        Desktop.Place(this,screen,anchor.X+Width*scale/2,anchor.Y+StripHeight*scale/2);
        // 显示 HWND 之前就准备好首帧，防止先显示实心条再从零淡入。
        IsHitTestVisible=false;
        ((UIElement)Content).Opacity=0;
        Show();
        initial=Anchor;
    }
}
