using System;
using System.Drawing;

namespace Jot;

internal enum RailSkin { Classic, Strawberry, Vanilla }

internal static class RailSkins
{
    public static RailSkin Parse(string? name) => name switch {
        "strawberry" => RailSkin.Strawberry, "vanilla" => RailSkin.Vanilla, _ => RailSkin.Classic
    };
}

// 坐标以七点重心为原点，随曲率变化保留弧长和页序。
internal readonly struct RailCurve
{
    public readonly double Bend;
    private readonly bool top;
    private readonly double curvature, mean, mirror;
    public RailCurve(double bend, Edge side)
    {
        Bend = bend;
        top = side == Edge.Top;
        curvature = bend * Math.PI / 63;
        mirror = side == Edge.Left ? -1 : 1;
        mean = 0;
        for (int i = 1; i <= 3; i++) mean += 2 * Across(18 * i) / 7;
    }

    public static double Curl(double distance)
    {
        double t = Math.Clamp((distance - 4) / 20, 0, 1);
        return t*t*(3-2*t);
    }

    public static double Advance(double bend, double target, double elapsed) =>
        bend + Math.Clamp(target-bend, -elapsed/90, elapsed/90);

    public static double Spring(double ms) => ms <= 0 || ms >= 210 ? 0 :
        Math.Sin(ms*.047)*Math.Exp(-ms/80)*Math.Min(1,(210-ms)/55);

    private double Across(double s) => curvature < .00001 ? 0 : (1-Math.Cos(curvature*s))/curvature;

    public PointF Offset(double s, double normal = 0)
    {
        double x = Across(s) - mean + normal * Math.Cos(curvature*s);
        double y = curvature < .00001 ? s : Math.Sin(curvature*s) * (1/curvature-normal);
        return new((float)(mirror*x), (float)y);
    }

    // 回吸途中仍可重新抓住条带。把指针从当前旋转角度转回到弧线上，保留抓取位置。
    public double GrabAt(double x, double y, double angle)
    {
        var (sin,cos) = Math.SinCos(angle * Math.PI/180);
        double across=x*cos+y*sin, along=y*cos-x*sin;
        if (curvature < .00001) return Math.Clamp(along,-63,63);
        double radians = Math.Atan2(along*curvature, 1-(across*mirror+mean)*curvature);
        return Math.Clamp(radians/curvature,-63,63);
    }

    public RailPose NoteAnchor(RailPose center, double scale)
    {
        // 条带变宽时便签退让到内缘，给糖霜和回弹留出间隙。
        double delta = (Offset(0).X - mirror*5*Bend)*scale;
        return top ? center with { Y = center.Y-delta } : center with { X = center.X+delta };
    }

    public RailPose Hold(Point cursor, double scale, double grab, Rectangle area)
    {
        var p = Offset(grab);
        // 靠边卷曲时，内侧圆点会把圆心推到屏幕外。沿边保留抓取点，
        // 垂直边缘方向先由圆心跟手，再平滑恢复原偏移，避免依赖硬裁剪造成停滞。
        double distance = (top ? cursor.Y-area.Top :
            mirror<0 ? cursor.X-area.Left : area.Right-cursor.X)/scale;
        double t = Math.Clamp((distance-36)/96,0,1);
        double inset = mirror*p.X;
        inset += Math.Max(0, 9*Bend-inset)*(1-t*t*(3-2*t));
        var anchor = top ? new RailPose(cursor.X-p.Y*scale,cursor.Y+inset*scale,-90)
                         : new RailPose(cursor.X-mirror*inset*scale,cursor.Y-p.Y*scale,0);
        return Fit(anchor,area,scale);
    }

    // 贴边前给弧线留出空间，避免第一个或最后一个点被屏幕裁掉。
    public RailPose Fit(RailPose pose, Rectangle area, double scale)
    {
        double angle = pose.Angle * Math.PI/180;
        var (sin,cos) = Math.SinCos(angle);
        double minX=0,maxX=0,minY=0,maxY=0;
        for (int s=-57; s<=57; s+=3)
        {
            var d = Offset(s);
            double x = d.X*cos-d.Y*sin, y = d.X*sin+d.Y*cos;
            minX=Math.Min(x,minX); maxX=Math.Max(x,maxX);
            minY=Math.Min(y,minY); maxY=Math.Max(y,maxY);
        }
        double pad=5.5 + 6*Bend;
        double Limit(double value,double min,double max) => min<=max ? Math.Clamp(value,min,max) : (min+max)/2;
        return new(Limit(pose.X,area.Left+(pad-minX)*scale,area.Right-(pad+maxX)*scale),
            Limit(pose.Y,area.Top+(pad-minY)*scale,area.Bottom-(pad+maxY)*scale),pose.Angle);
    }
}
