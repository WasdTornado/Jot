namespace Jot;

internal enum TrayAction { None, Open, Hide }

internal sealed class TrayGesture
{
    public static bool WaitForShell(string foreground, bool delayed, bool buttonDown) => foreground switch
    {
        "Shell_TrayWnd" or "Shell_SecondaryTrayWnd" => !delayed || buttonDown,
        "NotifyIconOverflowWindow" or "TopLevelWindowForOverflowXamlIsland" => true,
        _ => false
    };

    private bool? wasOpen;
    public void Press(bool open) => wasOpen = open;

    // 任务栏可能在按下和松开之间抢走焦点，导致非置顶便签提前收起。
    public TrayAction Release(bool open)
    {
        var initial = wasOpen;
        wasOpen = null;
        if (initial.HasValue && initial.Value != open) return TrayAction.None;
        return open ? TrayAction.Hide : TrayAction.Open;
    }
}
