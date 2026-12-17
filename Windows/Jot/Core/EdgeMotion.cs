using System;

namespace Jot;

internal record struct Pose(double X, double Y, double Angle)
{
    public static Pose At(int index, double p) => new(12 - 81 * p, (index - 3) * 18 - 53 - 17 * p, -25 + 7 * p);
}

internal sealed class EdgeMotion
{
    // 贴边入口独立于主窗。只有纸角正在交接时才需要给动效让位。
    public static bool ShowRail(bool enabled, bool fullScreen, bool fromEdge, bool revealing, bool retracting) =>
        enabled && !fullScreen && !(fromEdge && (revealing || retracting));

    public int Visible { get; private set; } = -1;
    public int Target { get; private set; } = -1;
    public double Amount { get; private set; }
    public Pose Pose => Pose.At(Visible, Amount);
    public static int Index(double offset, double scale) => (int)Math.Floor((offset / scale + 63) / 18);
    private double start, from;
    private enum Phase { Idle, Enter, Leave }
    private Phase phase;
    public bool Moving => phase != Phase.Idle;

    private void Begin(Phase next, double time) => (phase, start, from) = (next, time, Amount);

    public void Point(int index, double time, bool reduce = false)
    {
        if (reduce)
        {
            Target = Visible = index;
            Amount = index < 0 ? 0 : 1;
            phase = Phase.Idle;
            return;
        }
        if (index == Target) return;
        Target = index;
        if (Amount == 0 || Visible == index)
        {
            Visible = index;
            Begin(index < 0 ? Phase.Idle : Phase.Enter, time);
        }
        else if (phase != Phase.Leave) Begin(Phase.Leave, time);
    }

    public void Advance(double time)
    {
        var dt = Math.Max(0, time - start);
        if (phase == Phase.Leave)
        {
            double p = Math.Min(1, dt / 78);
            Amount = from * (1 - p * p * (2 - p));
            if (p == 1)
            {
                Visible = Target;
                Begin(Target < 0 ? Phase.Idle : Phase.Enter, time);
            }
        }
        else if (phase == Phase.Enter)
        {
            double p = Math.Min(1, dt / 165);
            Amount = 1 - (1 - from) * Math.Pow(1 - p, 3.7);
            if (p == 1) phase = Phase.Idle;
        }
    }
}
