using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Jot;

internal record Loaded(Note? Snapshot, bool Recovered = false);
internal record HistoryItem(string Id, Note Snapshot);

internal sealed partial class Notes
{
    private readonly string root;
    private string folder;

    public Notes(string root)
    {
        this.root = root;
        folder = CurrentFolder();
    }

    public static void CheckID(string id)
    {
        if (id is not ['p','a','g','e','-', >= '1' and <= '7']) throw new InvalidDataException("无效的便签页。");
    }

    private static Note Decode(byte[] data, string id)
    {
        var raw = JsonNode.Parse(data, documentOptions: new() { MaxDepth = 220 });
        // 将未知版本和损坏的正文区分开，版本数字溢出时也不能触发历史覆盖。
        if (raw is JsonObject obj && obj.TryGetPropertyValue("schemaVersion",out var version) &&
            (version is not JsonValue value || !value.TryGetValue<int>(out var v) || v != 1))
            throw new InvalidDataException("此版本暂不支持，原文件保持不变。");
        var note = raw?.Deserialize<Note>(Disk.Json) ?? throw new JsonException();
        try { note.Validate(id); }
        catch (InvalidDataException ex) { throw new JsonException("便签结构损坏。", ex); }
        return note;
    }

    public Loaded Load(string id)
    {
        CheckID(id);
        var path = Path.Combine(folder, id + ".json");
        byte[] data;
        try { data = File.ReadAllBytes(path); }
        catch (FileNotFoundException)
        {
            // 初始目录按需建页，整套恢复目录则一定写有七份正文。
            if (folder != Path.Combine(root,"notes"))
                throw new InvalidDataException($"恢复目录缺少 {id}.json，已停止读取，原文件未覆盖。");
            return new(null);
        }
        try { return new(Decode(data, id)); }
        catch (Exception ex) when (ex is JsonException or InvalidOperationException or FormatException)
        {
            var previous = ReadHistory(id).FirstOrDefault()?.Snapshot
                ?? throw new InvalidDataException("便签损坏且没有可用历史，原文件已保留。");
            Disk.Replace(Path.Combine(folder, $"corrupt-{id}-{Guid.NewGuid():N}.json"), data);
            Disk.Write(path, previous);
            return new(previous, true);
        }
    }

    public object Save(Note note)
    {
        note.Validate(note.PageID);
        var old = Load(note.PageID).Snapshot;
        if (old != null)
        {
            if (note.Revision < old.Revision || (note.Revision == old.Revision &&
                (!JsonNode.DeepEquals(old.Document, note.Document) || note.Selection != old.Selection)))
                throw new InvalidDataException("本机已有不同版本，未覆盖便签。请先导出当前页。");
            if (!JsonNode.DeepEquals(note.Document, old.Document)) Backup(old, false);
        }
        Disk.Write(Path.Combine(folder, note.PageID + ".json"), note);
        return new { note.PageID, note.Revision, ignored = false };
    }

    private string[] Files(string id)
    {
        CheckID(id);
        var dir = Path.Combine(folder, "backups", id);
        return Directory.Exists(dir) ? Directory.GetFiles(dir, "*.json").OrderDescending().ToArray() : [];
    }

    private void Backup(Note note, bool force)
    {
        var files = Files(note.PageID);
        if (!force && files.Length > 0 && DateTime.UtcNow - File.GetLastWriteTimeUtc(files[0]) < TimeSpan.FromMinutes(1)) return;
        Disk.Write(Path.Combine(folder, "backups", note.PageID, $"{DateTime.UtcNow.Ticks}-{Guid.NewGuid():N}.json"), note);
        // 清理旧历史失败不应中断当前保存，下次备份时会再次尝试。
        foreach (var expired in files.Skip(9))
        {
            try { File.Delete(expired); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    public HistoryItem[] History(string id) => ReadHistory(id).ToArray();

    private IEnumerable<HistoryItem> ReadHistory(string id)
    {
        foreach (var path in Files(id))
        {
            Note saved;
            try { saved = Decode(File.ReadAllBytes(path), id); }
            catch (Exception e) when (e is InvalidDataException or JsonException or InvalidOperationException or FormatException
                or IOException or UnauthorizedAccessException) { continue; }
            yield return new HistoryItem(Path.GetFileName(path),saved);
        }
    }

    public void Checkpoint(string id) => Backup(Load(id).Snapshot ?? Note.Empty(id), true);

    public Note RestoreHistory(string id, string backupID, long expectedRevision)
    {
        var current = Load(id).Snapshot ?? Note.Empty(id);
        if (current.Revision != expectedRevision) throw new InvalidDataException("当前页已变化，请重新预览。");
        var saved = ReadHistory(id).FirstOrDefault(x => x.Id == backupID)?.Snapshot ?? throw new InvalidDataException("历史版本已失效。");
        var next = saved with { Revision = expectedRevision + 1, UpdatedAt = DateTimeOffset.UtcNow };
        Backup(current, true);
        Save(next);
        return next;
    }
}
