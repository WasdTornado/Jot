using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Jot;

internal enum CloseDecision { Ignore, HideNow, ShutdownNow, Flush }

internal static class Preferences
{
    private static readonly HashSet<string> Themes = ["system", "light", "dark"];
    private static readonly HashSet<string> Skins = [
        "default", "grid", "cream", "marker", "mint", "sakura",
        "manuscript", "sea", "moon", "ink", "citrus"
    ];
    private static readonly HashSet<string> Fonts = ["auto", "system", "hand", "serif"];
    private static readonly HashSet<string> EdgeSkins = ["classic", "strawberry", "vanilla"];
    private static readonly string[] ShortcutActions = ["search", "previous", "next", "export"];
    private static readonly string[] Flags = [
        "guideSeen", "autoUpdate", "edgeEnabled", "hideCompleted",
        "decorations", "pinned", "reduceTransparency"
    ];

    // 启动时以默认配置为底合并本地偏好，防止旧版或缺失字段导致空引用崩溃。
    public static JsonObject Load(JsonObject defaults, JsonObject? saved)
    {
        var merged = defaults.DeepClone().AsObject();
        merged["edgeEnabled"] = merged["edgeEnabled"]?.GetValue<bool>() ?? true;
        merged["edgeSkin"] = NormalizeEdgeSkin(merged["edgeSkin"]);
        merged["usageStatistics"] = false;
        if (saved == null) return merged;

        foreach (var flag in Flags)
        {
            if (TryBool(saved[flag], out var value)) merged[flag] = value;
        }
        if (TryString(saved["pageID"], out var pageID) && IsValidPageID(pageID)) merged["pageID"] = pageID;
        if (TryString(saved["theme"], out var theme) && Themes.Contains(theme)) merged["theme"] = theme;
        if (TryString(saved["skin"], out var skin) && Skins.Contains(skin)) merged["skin"] = skin;
        if (TryString(saved["fontFamily"], out var font) && Fonts.Contains(font)) merged["fontFamily"] = font;
        if (saved.ContainsKey("edgeSkin")) merged["edgeSkin"] = NormalizeEdgeSkin(saved["edgeSkin"]);
        if (TryInt(saved["fontSize"], out var size) && size is 15 or 16 or 18) merged["fontSize"] = size;
        if (TryInt(saved["hoverDelay"], out var delay) && delay is >= 0 and <= 5000) merged["hoverDelay"] = delay;

        double width = TryDouble(saved["windowWidth"], out var w) && w is >= 360 and <= 2400
            ? w : merged["windowWidth"]?.GetValue<double>() ?? 480;
        double height = TryDouble(saved["windowHeight"], out var h) && h is >= 340 and <= 2400
            ? h : merged["windowHeight"]?.GetValue<double>() ?? 468;
        // 旧版沿用 Mac 的菜单栏占位，只迁移旧默认组合。
        if (width == 480 && height == 478) height = 468;
        merged["windowWidth"] = width;
        merged["windowHeight"] = height;

        if (TryDock(saved["dock"], out var dock)) merged["dock"] = JsonSerializer.SerializeToNode(dock, Disk.Json);
        if (TryKey(saved["hotKey"], out var hotKey)) merged["hotKey"] = JsonSerializer.SerializeToNode(hotKey, Disk.Json);
        if (saved["shortcuts"] is JsonObject savedShortcuts)
        {
            var shortcuts = merged["shortcuts"]?.AsObject() ?? new JsonObject();
            foreach (var action in ShortcutActions)
            {
                if (TryKey(savedShortcuts[action], out var key))
                    shortcuts[action] = JsonSerializer.SerializeToNode(key, Disk.Json);
            }
            merged["shortcuts"] = shortcuts;
        }
        merged.Remove("namesFolder");
        merged["usageStatistics"] = false;
        return merged;
    }

    // 校验网页提交的偏好，保护原生维护的窗口尺寸与快捷键不被旧请求回写覆盖。
    public static (JsonObject Runtime, JsonObject Persisted) PrepareSave(
        JsonObject current, JsonObject incoming, Dock dock, double width, double height,
        bool floating, ref bool priorPin, bool fromWeb)
    {
        var next = current.DeepClone().AsObject();
        string pageID = RequireString(incoming["pageID"], "无效的便签页。");
        Notes.CheckID(pageID);
        next["pageID"] = pageID;

        var names = incoming["pageNames"]?.Deserialize<Dictionary<string, string>>(Disk.Json)
            ?? throw new InvalidDataException("设置中缺少便签页名。");
        Notes.CheckNames(names);
        next["pageNames"] = JsonSerializer.SerializeToNode(names, Disk.Json);

        string theme = RequireString(incoming["theme"], "外观主题无效。");
        if (!Themes.Contains(theme)) throw new InvalidDataException("外观主题无效。");
        next["theme"] = theme;

        string skin = RequireString(incoming["skin"], "便签皮肤无效。");
        if (!Skins.Contains(skin)) throw new InvalidDataException("便签皮肤无效。");
        next["skin"] = skin;

        string font = RequireString(incoming["fontFamily"], "正文字体无效。");
        if (!Fonts.Contains(font)) throw new InvalidDataException("正文字体无效。");
        next["fontFamily"] = font;

        if (!TryInt(incoming["fontSize"], out var fontSize) || fontSize is not (15 or 16 or 18))
            throw new InvalidDataException("字号设置无效。");
        next["fontSize"] = fontSize;

        if (incoming["edgeSkin"] is JsonNode edgeSkinNode)
        {
            if (!TryString(edgeSkinNode, out var edgeSkin) || !EdgeSkins.Contains(edgeSkin))
                throw new InvalidDataException("悬浮条皮肤无效。");
            next["edgeSkin"] = edgeSkin;
        }

        foreach (var flag in Flags)
        {
            if (!incoming.ContainsKey(flag) || incoming[flag] is null) continue;
            if (!TryBool(incoming[flag], out var value))
                throw new InvalidDataException($"设置项 {flag} 无效。");
            next[flag] = value;
        }

        bool currentPin = current["pinned"]?.GetValue<bool>() ?? false;
        bool nextPin = next["pinned"]?.GetValue<bool>() ?? false;
        // 自由移动期间用户主动点击图钉时，同步更新归位与持久化的置顶意图。
        if (floating && fromWeb && nextPin != currentPin) priorPin = nextPin;

        if (fromWeb)
        {
            // 快捷键只能通过专门的改键消息更新，防止排队中的普通设置覆盖最新快捷键。
            if (current["hotKey"] != null) next["hotKey"] = current["hotKey"]!.DeepClone();
            if (current["shortcuts"] != null) next["shortcuts"] = current["shortcuts"]!.DeepClone();
        }
        else
        {
            if (incoming["hotKey"] != null) next["hotKey"] = incoming["hotKey"]!.DeepClone();
            if (incoming["shortcuts"] != null) next["shortcuts"] = incoming["shortcuts"]!.DeepClone();
        }

        next["dock"] = JsonSerializer.SerializeToNode(dock, Disk.Json);
        next["windowWidth"] = width;
        next["windowHeight"] = height;
        next["usageStatistics"] = false;
        next.Remove("namesFolder");

        var persisted = next.DeepClone().AsObject();
        if (floating) persisted["pinned"] = priorPin;
        return (next, persisted);
    }

    // 编辑器尚未就绪时不存在未保存输入：退出请求直接放行，避免加载异常时锁死进程。
    public static CloseDecision DecideClose(bool ready, bool exit, bool active, bool fold)
    {
        if (ready) return CloseDecision.Flush;
        if (exit) return CloseDecision.ShutdownNow;
        if (active && !fold) return CloseDecision.HideNow;
        return CloseDecision.Ignore;
    }

    public static Dock ReadDock(JsonNode? node) => TryDock(node, out var dock) ? dock : Dock.Default;

    private static string NormalizeEdgeSkin(JsonNode? node) =>
        TryString(node, out var value) && EdgeSkins.Contains(value) ? value : "classic";

    private static bool IsValidPageID(string id) => id is ['p', 'a', 'g', 'e', '-', >= '1' and <= '7'];

    private static string RequireString(JsonNode? node, string error) =>
        TryString(node, out var value) ? value : throw new InvalidDataException(error);

    private static bool TryString(JsonNode? node, out string value)
    {
        if (node is JsonValue v && v.GetValueKind() == JsonValueKind.String && v.TryGetValue<string>(out var s))
        {
            value = s;
            return true;
        }
        value = "";
        return false;
    }

    private static bool TryBool(JsonNode? node, out bool value)
    {
        if (node is JsonValue v && v.GetValueKind() is JsonValueKind.True or JsonValueKind.False && v.TryGetValue<bool>(out value))
            return true;
        value = false;
        return false;
    }

    private static bool TryInt(JsonNode? node, out int value)
    {
        if (node is JsonValue v && v.GetValueKind() == JsonValueKind.Number && v.TryGetValue<int>(out value))
            return true;
        value = 0;
        return false;
    }

    private static bool TryDouble(JsonNode? node, out double value)
    {
        if (node is JsonValue v && v.GetValueKind() == JsonValueKind.Number && v.TryGetValue<double>(out value) && double.IsFinite(value))
            return true;
        value = 0;
        return false;
    }

    private static bool TryDock(JsonNode? node, out Dock dock)
    {
        dock = Dock.Default;
        try
        {
            if (node?.Deserialize<Dock>(Disk.Json) is { } parsed &&
                Enum.IsDefined(parsed.Side) && double.IsFinite(parsed.Fraction) &&
                parsed.Fraction is >= 0 and <= 1 && parsed.Device != null)
            {
                dock = parsed;
                return true;
            }
        }
        catch (JsonException) { }
        return false;
    }

    private static bool TryKey(JsonNode? node, out Key key)
    {
        key = default!;
        try
        {
            if (node?.Deserialize<Key>(Disk.Json) is { } parsed &&
                parsed.KeyCode is (>= 65 and <= 90) or 37 or 39 &&
                (parsed.Modifiers & 2) != 0 && (parsed.Modifiers & ~7) == 0 &&
                !string.IsNullOrWhiteSpace(parsed.Label) && parsed.Label.Length <= 30)
            {
                key = parsed;
                return true;
            }
        }
        catch (JsonException) { }
        return false;
    }
}
