using System.IO;
using System.Linq;
using System.Text.Json.Nodes;

namespace Jot;

internal sealed record Key(int KeyCode, int Modifiers, string Label)
{
    public Key? AppendKey()
    {
        if ((Modifiers & 4) != 0) return null;
        return this with { Modifiers = Modifiers | 4, Label = Label.Insert(Label.LastIndexOf('+')+1,"Shift+") };
    }

    public bool Matches(JsonNode? value) => value?["keyCode"]?.GetValue<int>() == KeyCode &&
        value?["modifiers"]?.GetValue<int>() == Modifiers;

    public bool AppendConflict(JsonObject shortcuts) =>
        AppendKey() is Key append && shortcuts.Any(pair => append.Matches(pair.Value));

    public void ValidateShortcut(JsonObject shortcuts, string action, Key global)
    {
        if (action != "global" && !shortcuts.ContainsKey(action)) throw new InvalidDataException("无效的快捷键。");
        if (shortcuts.Any(pair => pair.Key != action && Matches(pair.Value)) ||
            (action != "global" && global.KeyCode == KeyCode && global.Modifiers == Modifiers))
            throw new InvalidDataException("此快捷键已用于其他操作。");

        // 两种改键顺序都需要检查全局键附加 Shift 生成的快速追加组合。
        if (action == "global" && AppendConflict(shortcuts))
            throw new InvalidDataException($"快速追加键 {AppendKey()!.Label} 已用于其他操作，请先修改。");
        if (action != "global" && global.AppendKey() is Key reserved &&
            reserved.KeyCode == KeyCode && reserved.Modifiers == Modifiers)
            throw new InvalidDataException("此快捷键已用于快速追加，请换一个组合。");
    }
}
