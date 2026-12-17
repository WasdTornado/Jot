using System;
using System.Windows;
using System.Windows.Media;

namespace Jot;

internal sealed partial class EdgeWindow
{
    private static Pen RoundPen(Brush color, double width) => new(color,width) {
        StartLineCap=PenLineCap.Round, EndLineCap=PenLineCap.Round, LineJoin=PenLineJoin.Round
    };

    private static SolidColorBrush Paint(int rgb) => new(Color.FromRgb((byte)(rgb>>16),(byte)(rgb>>8),(byte)rgb));

    private void DrawCurve(DrawingContext dc)
    {
        var curve=new RailCurve(bend,dock.Side);
        var glaze=Skin==RailSkin.Classic ? 0 : Math.Clamp((bend-.12)/.78,0,1);
        bool pink=Skin==RailSkin.Strawberry;
        double half=57+6*Math.Clamp((bend-.82)/.18,0,1);
        Point At(double s,double normal=0)
        {
            var d=curve.Offset(s,normal);
            return new Point(d.X,d.Y);
        }

        // 面包与糖霜沿同一条弧线绘制，收回时逐渐露出原来的纸色。
        StreamGeometry Strip(bool icing)
        {
            var geometry=new StreamGeometry();
            using var g=geometry.Open();
            for(int i=0;i<=100;i++)
            {
                double s=half*(i/50d-1);
                double ripple=icing ? glaze*(.78*Math.Sin(.45*s)+.38*Math.Sin(.8*s)) : 0;
                var p=At(s,ripple);
                if(i==0) g.BeginFigure(p,false,bend>=.999);
                else g.LineTo(p,true,true);
            }
            return geometry;
        }
        void Stroke(StreamGeometry shape,Brush color,double width,double y=0)
        {
            dc.PushTransform(new TranslateTransform(0,y));
            dc.DrawGeometry(null,RoundPen(color,width),shape);
            dc.Pop();
        }

        var strip=Strip(false);
        Stroke(strip,new SolidColorBrush(Color.FromArgb(56,62,61,70)),15+6*glaze,glaze);
        Stroke(strip,Paint(0xfffefa),14+6*glaze);
        if(glaze>0)
        {
            var frosting=Strip(true);
            dc.PushOpacity(glaze);
            Stroke(strip,Paint(0xb65d2b),14+6*glaze,1.25*glaze);
            Stroke(strip,Paint(0xe79347),14+6*glaze);
            Stroke(strip,Paint(0xffc675),14+5*glaze,-.75*glaze);
            Stroke(frosting,Paint(pink?0xdc6b85:0xe9ac62),14+1.5*glaze,.35);
            Stroke(frosting,Paint(pink?0xff9db6:0xffe5b3),14+1.5*glaze,-1.2);
            Stroke(frosting,Paint(pink?0xffbdcc:0xfff2d9),13,-1.8);
            var white=RoundPen(Brushes.White,1.35);
            var accent=RoundPen(Paint(pink?0xffeb89:0xf29b82),1.35);
            for(int i=0;i<14;i++)
            {
                var p=At(-49.5+i*9,(i%2==1?1:-1)*(i%3==0?3.2:4));
                dc.DrawLine(i%3==0?accent:white,new Point(p.X-.95,p.Y-1.6),new Point(p.X+1,p.Y-(i%3==0?.25:2.8)));
            }
            dc.Pop();
        }
        var shine=new SolidColorBrush(Color.FromArgb((byte)(158*glaze),255,255,255));
        for(int i=0;i<colors.Length;i++)
        {
            var p=At((i-3)*18);
            p.Y-=.48*glaze;
            dc.DrawEllipse(colors[i],null,p,2.65,2.65);
            if(glaze>0)dc.DrawEllipse(shine,null,new Point(p.X-.8,p.Y-1),.8,.8);
        }
    }
}
