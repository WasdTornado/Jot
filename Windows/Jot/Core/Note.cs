using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Jot;

internal record Selection(int Anchor, int Head, double? ScrollTop = null);
internal record Note(int SchemaVersion, string PageID, long Revision, DateTimeOffset UpdatedAt, JsonObject Document, Selection Selection)
{
    public static Note Empty(string id) => new(1, id, 0, DateTimeOffset.UtcNow,
        JsonNode.Parse("""{"type":"doc","content":[{"type":"paragraph"}]}""")!.AsObject(), new(1, 1));

    public void Validate(string id)
    {
        Notes.CheckID(id);
        if (SchemaVersion != 1 || PageID != id || Revision is < 0 or > 9007199254740991 ||
            UpdatedAt == default || Selection is not { Anchor: >= 0, Head: >= 0 } || Selection.ScrollTop < 0 ||
            Document?["type"]?.GetValue<string>() != "doc")
            throw new InvalidDataException("便签内容或版本无效，原文件已保留。");
        ValidateNode(Document);
    }

    // 与 NoteSnapshot.swift 的可编辑节点保持一致；完整导入还会交给 Tiptap 校验。
    private static void ValidateNode(JsonNode? node)
    {
        var kind = node?["type"]?.GetValue<string>();
        var children = node?["content"]?.AsArray() ?? [];
        bool All(params string[] types) => children.All(item => types.Contains(item?["type"]?.GetValue<string>()));
        bool Blocks() => children.Count > 0 && All("paragraph","heading","blockquote","codeBlock","horizontalRule","bulletList","orderedList","taskList");
        var valid = kind switch {
            "doc" or "blockquote" => Blocks(),
            "paragraph" => All("text","hardBreak"),
            "heading" => All("text","hardBreak") && node?["attrs"]?["level"]?.GetValue<int>() is null or 1 or 2 or 3,
            "codeBlock" => All("text") && children.All(t => t?["marks"]?.AsArray().Count is null or 0),
            "bulletList" or "orderedList" => children.Count > 0 && All("listItem"),
            "taskList" => children.Count > 0 && All("taskItem"),
            "listItem" or "taskItem" => Blocks() && children[0]?["type"]?.GetValue<string>() == "paragraph"
                && node?["attrs"]?["checked"]?.GetValueKind() is null or JsonValueKind.True or JsonValueKind.False,
            "text" => children.Count == 0 && !string.IsNullOrEmpty(node?["text"]?.GetValue<string>()),
            "hardBreak" or "horizontalRule" => children.Count == 0,
            _ => false
        };
        if (node?["marks"] is JsonNode marks)
            valid &= kind is "text" or "hardBreak" && marks.AsArray().All(m =>
                m?["type"]?.GetValue<string>() is "bold" or "italic" or "strike" or "code" or "link" or "underline");
        if (!valid) throw new InvalidDataException("便签含有无法识别的格式。");
        foreach (var child in children) ValidateNode(child);
    }
}

internal static class Disk
{
    public static readonly JsonSerializerOptions Json = new() {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase, MaxDepth = 220, RespectRequiredConstructorParameters = true
    };

    public static T Read<T>(string path) =>
        JsonSerializer.Deserialize<T>(File.ReadAllBytes(path), Json) ?? throw new InvalidDataException("文件为空。");

    public static void Write(string path, object value) => Replace(path, JsonSerializer.SerializeToUtf8Bytes(value, Json));

    public static void Replace(string path, byte[] data)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            using (var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                stream.Write(data);
                stream.Flush(true);
            }
            File.Move(temp, path, true);
        }
        finally { File.Delete(temp); }
    }
}
