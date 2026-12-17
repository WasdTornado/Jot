using System;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Animation;

namespace Jot;

internal sealed partial class EditorWindow
{
    private int transition;
    private bool revealing;
    private bool fromEdge;

    private void UpdateClip()
    {
        if (!revealing && !retracting && ActualWidth > 0 && ActualHeight > 0)
        {
            sheet.Clip = new RectangleGeometry(new Rect(0,0,ActualWidth,ActualHeight),CornerRadius,CornerRadius);
            if (glass && !SetRoundedGlass(true)) { SetGlass(false); SetCover(1); }
        }
    }

    private void BeginReveal(Pose? pose)
    {
        web.BeginAnimation(OpacityProperty,null);
        SetCover(1);
        SetGlass(false);
        fromEdge = pose.HasValue;
        Transition(true, pose, RefreshEdge);
    }

    private void BeginRetraction(Action done)
    {
        var index = Array.FindIndex(pages, page => page.Id == settings["pageID"]?.GetValue<string>());
        Pose? pose = fromEdge && enabled && !floating && index >= 0 ? Pose.At(index,1) : null;
        var closingSequence = ++transition;
        SetCover(1, 48, () => {
            if (closingSequence != transition || !retracting || closing) return;
            SetGlass(false);
            if (folding && strip != null) TransferStrip(strip,false,done);
            else Transition(false,pose,done);
        });
    }

    private void ExpandStrip(FoldWindow panel)
    {
        fromEdge=false;
        revealing=true;
        SetCover(1);
        SetGlass(false);
        if (!IsVisible)
        {
            // 先让极简条保持可见，主窗只在定位并裁好首帧之后接手。
            sheet.Clip=Geometry.Empty;
            Show();
        }
        var cursor=System.Windows.Forms.Cursor.Position;
        var local=PointFromScreen(new Point(cursor.X,cursor.Y));
        Post(new {type="quickPanel",mode="strip",pointerX=local.X,pointerY=local.Y});
        TransferStrip(panel,true,UpdateGlass);
    }

    // 极简条与编辑器共享同一块纸面。只收放裁剪区域，不缩放 WebView 或令两窗同时透明。
    private void TransferStrip(FoldWindow panel, bool opening, Action done)
    {
        int sequence=++transition;
        revealing=opening;
        var full=new Rect(0,0,ActualWidth,ActualHeight);
        var small=panel.BoundsIn(this);
        var start=sheet.Clip is RectangleGeometry current ? current.Rect : opening ? small : full;
        var end=opening ? full : small;
        var radius=opening ? FoldWindow.StripRadius : CornerRadius;
        var clip=new RectangleGeometry(start,radius,radius);
        sheet.Clip=clip;
        sheet.RenderTransform=Transform.Identity;
        sheet.BeginAnimation(OpacityProperty,null);
        sheet.Opacity=1;
        var duration=SystemParameters.ClientAreaAnimation
            ? TimeSpan.FromMilliseconds(opening ? 205 : 185) : TimeSpan.Zero;
        panel.Transfer(web,opening,duration);
        void Finish()
        {
            if (sequence!=transition || closing) return;
            revealing=false;
            if (opening)
            {
                web.BeginAnimation(OpacityProperty,null);
                UpdateClip();
            }
            panel.CompleteTransfer(opening);
            done();
        }
        if (duration==TimeSpan.Zero) { Finish(); return; }
        var ease=new CubicEase { EasingMode=EasingMode.EaseInOut };
        var bounds=new RectAnimation(start,end,duration) { EasingFunction=ease };
        var rounding=new DoubleAnimation(radius,opening ? CornerRadius : FoldWindow.StripRadius,duration) { EasingFunction=ease };
        clip.BeginAnimation(RectangleGeometry.RadiusXProperty,rounding);
        clip.BeginAnimation(RectangleGeometry.RadiusYProperty,rounding);
        bounds.Completed+=(_,_)=>Finish();
        clip.BeginAnimation(RectangleGeometry.RectProperty,bounds);
    }

    private void Transition(bool opening, Pose? pose, Action done)
    {
        int sequence = ++transition;

        revealing = opening;
        bool animated = SystemParameters.ClientAreaAnimation && ready;
        var width = opening ? Width : ActualWidth;
        var height = opening ? Height : ActualHeight;
        var full = new Rect(0,0,width,height);
        var clip = new RectangleGeometry(full,CornerRadius,CornerRadius);
        sheet.Clip = clip;
        var rotate = new RotateTransform();
        var move = new TranslateTransform();
        sheet.RenderTransform = new TransformGroup { Children = { rotate, move } };
        double startAlpha = sheet.Opacity;
        sheet.BeginAnimation(OpacityProperty,null);
        sheet.Opacity = opening ? 0 : startAlpha;
        void Finish()
        {
            if (transition != sequence || closing) return;
            sheet.BeginAnimation(OpacityProperty,null);
            sheet.Opacity = opening ? 1 : 0;
            sheet.RenderTransform = Transform.Identity;
            revealing = false;
            UpdateClip();
            if (opening) UpdateGlass();
            done();
        }
        if (!animated) { Finish(); return; }
        var ms = opening ? (pose.HasValue ? 290 : 155) : (pose.HasValue ? 195 : 125);
        var duration = TimeSpan.FromMilliseconds(ms);
        var spline = opening ? new KeySpline(.18,.85,.22,1) : new KeySpline(.42,0,.8,.45);
        var corner = new Rect(0,0,192,175);
        double dx = 0, dy = 10, angle = 0;
        if (pose is Pose leaf)
        {
            var screen = DockScreen;
            var area = screen.WorkingArea;
            double scale = Desktop.Scale(screen);
            var anchor = dock.Anchor(area, scale);
            var rect = dock.Place(area,scale,width,height);
            double x = (anchor.X - rect.Left)/scale, y = (anchor.Y - rect.Top)/scale;
            switch (dock.Side)
            {
                case Edge.Left:
                    rotate.CenterX = width;
                    corner.X = width - corner.Width;
                    (dx,dy,angle) = (x - leaf.X - width, y + leaf.Y, -leaf.Angle);
                    break;
                case Edge.Top:
                    rotate.CenterY = height;
                    corner = new(0,height-192,175,192);
                    (dx,dy,angle) = (x + leaf.Y, y - leaf.X - height, leaf.Angle);
                    break;
                default:
                    (dx,dy,angle) = (x + leaf.X, y + leaf.Y, leaf.Angle);
                    break;
            }
            var radius = new DoubleAnimation(opening ? 16 : CornerRadius, opening ? CornerRadius : 16, duration);
            clip.BeginAnimation(RectangleGeometry.RadiusXProperty,radius);
            clip.BeginAnimation(RectangleGeometry.RadiusYProperty,radius);
            clip.BeginAnimation(RectangleGeometry.RectProperty, new RectAnimationUsingKeyFrames { KeyFrames = {
                new LinearRectKeyFrame(opening ? corner : full,TimeSpan.Zero),
                new SplineRectKeyFrame(opening ? full : corner,duration,spline) } });
        }
        DoubleAnimationUsingKeyFrames Motion(double value) => new() { KeyFrames = {
            new LinearDoubleKeyFrame(opening ? value : 0, TimeSpan.Zero),
            new SplineDoubleKeyFrame(opening ? 0 : value,duration,spline) } };
        rotate.BeginAnimation(RotateTransform.AngleProperty,Motion(angle));
        move.BeginAnimation(TranslateTransform.XProperty,Motion(dx));
        move.BeginAnimation(TranslateTransform.YProperty,Motion(dy));
        var fade = new DoubleAnimationUsingKeyFrames { KeyFrames = {
            new LinearDoubleKeyFrame(opening ? 0 : startAlpha,TimeSpan.Zero),
            new LinearDoubleKeyFrame(opening ? 1 : startAlpha,TimeSpan.FromMilliseconds(ms * (opening ? .40 : .32))),
            new LinearDoubleKeyFrame(opening ? 1 : 0,duration) } };
        fade.Completed += (_,_) => Finish();
        sheet.BeginAnimation(OpacityProperty,fade);



    }
}
