using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Nodes;

namespace Jot;

internal record FoldPreview(string Title, string[] Lines, int Remaining = 0, long Revision = 0)
{
    public int[] Indices { get; init; } = [];
    public static FoldPreview Read(JsonObject doc, long revision=0)
    {
        var lines = new List<string>();
        var tasks = new List<string>();
        var indices = new List<int>();
        int remaining = 0, taskIndex = 0;
        bool hasTasks = false;
        static string Text(JsonNode? node) => node?["type"]?.ToString() == "hardBreak" ? "\n" : node?["text"]?.ToString() ??
            string.Concat(node?["content"]?.AsArray().Select(Text) ?? []);
        static string[] Rows(JsonNode? node) => Text(node).Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        void Walk(JsonNode node, bool inTask)
        {
            var kind = node["type"]?.ToString();
            if (kind == "taskItem")
            {
                inTask = hasTasks = true;
                int index = taskIndex++;
                if (node["attrs"]?["checked"]?.GetValue<bool>() != true && ++remaining <= 3)
                {
                    indices.Add(index);
                    // 同一待办的多行补充共用一个复选框和一个索引。
                    var label = string.Join(" ", Rows(node["content"]?[0]));
                    tasks.Add(label.Length == 0 ? "未命名待办" : label);
                }
            }
            if (kind is "paragraph" or "heading" or "codeBlock")
            {
                if (!inTask && lines.Count < 2) lines.AddRange(Rows(node).Take(2 - lines.Count));
                return;
            }
            if (node["content"] is JsonArray children) foreach (var child in children) Walk(child!,inTask);
        }
        Walk(doc,false);
        return new(lines.FirstOrDefault() ?? (hasTasks ? "待办清单" : "空白便签"),
            tasks.Count > 0 ? tasks.ToArray() : lines.Count > 1 ? [lines[1]] :
            hasTasks ? ["待办已全部完成"] : [],remaining,revision) { Indices=indices.ToArray() };
    }
}
