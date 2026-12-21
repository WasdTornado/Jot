using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;

namespace Jot;

internal record FiledPage(Guid Id, string Title, DateTimeOffset Date, Note Snapshot)
{
    public void Validate()
    {
        // 按字素簇计长，兼容从 Mac 导入的组合 Emoji 归档标题。
        if (Id == Guid.Empty || Date == default || string.IsNullOrWhiteSpace(Title) ||
            Title.Length > 1600 || new StringInfo(Title).LengthInTextElements > 80 ||
            Title.Any(char.IsControl) || Snapshot == null)
            throw new InvalidDataException("归档信息无效，原文件已保留。");
        Snapshot.Validate(Snapshot.PageID);
    }
}
internal record PageTurn(Guid Id, Note Snapshot);

internal sealed partial class Notes
{
    // 老版本所有恢复目录共用根目录的归档。新备份随七页一起原子切换。
    private string? shelf;
    private string Shelf => shelf ?? Path.Combine(root, "filed-pages");
    private string EntryPath(Guid id) => Path.Combine(Shelf, id.ToString("D") + ".json");

    private FiledPage ReadFiled(Guid id)
    {
        var item = Disk.Read<FiledPage>(EntryPath(id));
        if (item.Id != id) throw new InvalidDataException("归档编号不匹配，原文件已保留。");
        item.Validate();
        return item;
    }

    public IReadOnlyList<FiledPage> FiledPages(bool requireComplete=false)
    {
        var entries = new List<FiledPage>();
        try
        {
            foreach (var path in Directory.EnumerateFiles(Shelf, "*.json"))
            {
                try
                {
                    if (!Guid.TryParseExact(Path.GetFileNameWithoutExtension(path),"D",out var id))
                        throw new InvalidDataException("归档文件名异常。");
                    entries.Add(ReadFiled(id));
                }
                catch (Exception ex) when (ex is IOException or InvalidDataException or UnauthorizedAccessException
                    or System.Text.Json.JsonException or InvalidOperationException)
                {
                    // 浏览时允许排除坏文件，完整备份与恢复则绝不能静默漏项。
                    if (requireComplete) throw new InvalidDataException("有归档无法读取，已停止备份或恢复。",ex);
                }
            }
        }
        catch (DirectoryNotFoundException) when (shelf == null && !Directory.Exists(Shelf)) { }
        return entries.OrderByDescending(e=>e.Date).ToArray();
    }

    public void DeleteFiledPage(Guid id)
    {
        ReadFiled(id);
        File.Delete(EntryPath(id));
    }

    private static bool Blank(Note note) =>
        note.Document["content"]?.AsArray() is { Count: 1 } blocks &&
        blocks[0]?["type"]?.ToString() == "paragraph" && (blocks[0]?["content"]?.AsArray().Count ?? 0) == 0;

    private Note CheckedPage(string pageID, long expectedRevision)
    {
        var current = Load(pageID).Snapshot ?? Note.Empty(pageID);
        if (current.Revision != expectedRevision) throw new InvalidDataException("便签已变化，请重新预览。");
        return current;
    }

    private Guid ReplacePage(Note previous, Note next, string title)
    {
        var id = Guid.NewGuid();
        bool preserve = !Blank(previous);
        // 先保存旧内容。即使换页时断电，也至少有一份完整正文。
        if (preserve) Disk.Write(EntryPath(id), new FiledPage(id,title,DateTimeOffset.UtcNow,previous));
        try { Save(next); }
        catch
        {
            if (preserve) File.Delete(EntryPath(id));
            throw;
        }
        return id;
    }

    public PageTurn TurnPage(string pageID, long expectedRevision, string title)
    {
        var current = CheckedPage(pageID,expectedRevision);
        title = title.Trim();
        if (Blank(current) || title.Length == 0 || title.Length > 1600 ||
            new StringInfo(title).LengthInTextElements > 80 || title.Any(char.IsControl))
            throw new InvalidDataException("请确认便签有内容，归档名称在 1 至 80 字之间。");
        var blank = Note.Empty(pageID) with { Revision = expectedRevision + 1 };
        return new(ReplacePage(current,blank,title),blank);
    }

    public Note RestoreFiledPage(string pageID, long expectedRevision, Guid id, bool undo)
    {
        var item = ReadFiled(id);
        if (item.Snapshot.PageID != pageID) throw new InvalidDataException("归档与目标页不一致。");
        var current = CheckedPage(pageID,expectedRevision);
        var restored = item.Snapshot with { Revision = expectedRevision + 1, UpdatedAt = DateTimeOffset.UtcNow };
        ReplacePage(current,restored,"恢复前 · " + string.Concat(item.Title.EnumerateRunes().Take(60)));
        // 正文已经写入，清理撤销记录失败时保留额外副本，避免错误地让编辑器继续使用旧版本。
        if (undo)
        {
            try { File.Delete(EntryPath(id)); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        }
        return restored;
    }
}
