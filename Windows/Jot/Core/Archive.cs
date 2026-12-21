using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Jot;

internal record Archive(string Format, int Version, DateTimeOffset CreatedAt, Dictionary<string,string> PageNames, Note[] Notes, FiledPage[]? FiledPages = null)
{
    public const long MaxBytes = 20 * 1024 * 1024;

    public static Archive ReadFile(string path)
    {
        var info = new FileInfo(path);
        if (info.Length > MaxBytes)
            throw new InvalidDataException("备份超过 20 MB，无法导入。");
        var archive = Disk.Read<Archive>(path);
        archive.Validate();
        return archive;
    }

    public void Validate()
    {
        if (Format != "tot-notes-backup" || Version != 1 || CreatedAt == default ||
            Notes?.Length != 7 || Notes.Any(n => n == null) || Notes.Select(n => n.PageID).Distinct().Count() != 7)
            throw new InvalidDataException("请选择有效的 Jot 七页 JSON 备份。");
        Jot.Notes.CheckNames(PageNames);
        foreach (var note in Notes) note.Validate(note.PageID);
        var ids = new HashSet<Guid>();
        foreach (var entry in FiledPages ?? [])
        {
            if (entry == null || !ids.Add(entry.Id)) throw new InvalidDataException("归档缺失或编号重复。");
            entry.Validate();
        }
    }
}

internal sealed partial class Notes
{
    private record Generation(Guid Id, bool Initial = false, bool HasShelf = false);
    private string Pointer => Path.Combine(root, "current.json");
    private string Folder(Guid id) => Path.Combine(root, "sets", id.ToString("N"));
    private string BackupPath(Guid id) => Path.Combine(root, "workspace-backups", id.ToString("N") + ".json");
    private string NamesPath => Path.Combine(folder, "page-names.json");
    public string PreferencesPath => Path.Combine(root,"settings.json");
    public Dictionary<string,string> Names
    {
        get
        {
            try
            {
                var preferences = Disk.Read<JsonObject>(PreferencesPath);
                if (preferences["namesFolder"]?.GetValue<string>() == Path.GetFileName(folder))
                    return ReadNames(preferences);
            }
            catch (FileNotFoundException) { }
            // 首次升级或刚完成整套恢复时，从这一套便签自带的页名开始。
            try { var names = Disk.Read<Dictionary<string,string>>(NamesPath); CheckNames(names); return names; }
            catch (FileNotFoundException) when (folder == Path.Combine(root,"notes")) { return []; }
            catch (FileNotFoundException ex)
            {
                throw new InvalidDataException("恢复目录缺少 page-names.json，无法确认页名，原文件未覆盖。", ex);
            }
        }
    }

    private string CurrentFolder()
    {
        Directory.CreateDirectory(root);
        try
        {
            var generation = Disk.Read<Generation>(Pointer);
            if (generation.Initial != (generation.Id == Guid.Empty))
                throw new InvalidDataException("当前便签目录标识异常，原文件已保留。");
            var active = generation.Initial ? Path.Combine(root,"notes") : Folder(generation.Id);
            if (!Directory.Exists(active)) throw new InvalidDataException("找不到已恢复的便签目录，未创建空页。");
            if (generation.HasShelf)
            {
                shelf = Path.Combine(active,"filed-pages");
                if (!Directory.Exists(shelf)) throw new InvalidDataException("当前归档目录缺失，原文件已保留。");
            }
            return active;
        }
        catch (FileNotFoundException)
        {
            // 有过恢复记录时，创建时间和最近编辑时间都不能证明哪一套是当前数据。
            if (Directory.Exists(Path.Combine(root,"sets")) || Directory.Exists(Path.Combine(root,"workspace-backups")))
                throw new InvalidDataException("找不到 current.json，无法确认当前便签目录。已停止打开，原文件均已保留。请从备份还原对应的 current.json。");
            return Directory.CreateDirectory(Path.Combine(root,"notes")).FullName;
        }
    }

    public static void CheckNames(Dictionary<string,string> names)
    {
        ArgumentNullException.ThrowIfNull(names);
        foreach (var (id, name) in names)
        {
            CheckID(id);
            // 与 Mac 端一致拒绝空白页名，并按字素簇计长以兼容组合 Emoji。
            if (string.IsNullOrWhiteSpace(name) || name.Length > 400 ||
                new StringInfo(name).LengthInTextElements > 20 || name.Any(char.IsControl))
                throw new InvalidDataException("页名不能为空，最多 20 字且不能包含控制字符。");
        }
    }

    public static string DisplayName(JsonObject? settings, string pageID, string fallback) =>
        settings?["pageNames"]?[pageID] is JsonValue value && value.TryGetValue<string>(out var custom) &&
        !string.IsNullOrWhiteSpace(custom) && !custom.Any(char.IsControl) ? custom : fallback;

    private static Dictionary<string,string> ReadNames(JsonObject preferences)
    {
        var names = preferences["pageNames"]?.Deserialize<Dictionary<string,string>>(Disk.Json)
            ?? throw new InvalidDataException("设置中缺少便签页名。");
        CheckNames(names);
        return names;
    }

    public void SavePreferences(JsonObject preferences)
    {
        ReadNames(preferences);
        // 页名和偏好在同一个文件中原子替换。绑定当前目录，防止整套恢复后串用旧页名。
        preferences["namesFolder"] = Path.GetFileName(folder);
        Disk.Write(PreferencesPath,preferences);
    }

    public Archive Export() => new("tot-notes-backup", 1, DateTimeOffset.UtcNow, Names,
        Enumerable.Range(1, 7).Select(n => $"page-{n}").Select(id => Load(id).Snapshot ?? Note.Empty(id)).ToArray(), FiledPages(requireComplete:true).ToArray());

    public Archive Recovery()
    {
        var generation = File.Exists(Pointer) ? Disk.Read<Generation>(Pointer) : null;
        if (generation == null || generation.Initial)
            throw new InvalidDataException("还没有可找回的整套备份。");
        return Disk.Read<Archive>(BackupPath(generation.Id));
    }

    public Archive Restore(Archive archive)
    {
        archive.Validate();
        var before = Export();
        var id = Guid.NewGuid();
        var next = Folder(id);
        // 首次恢复开始前先明确指向旧目录，中途断电也能安全加载恢复前的内容。
        if (!File.Exists(Pointer) && folder == Path.Combine(root,"notes"))
            Disk.Write(Pointer, new Generation(Guid.Empty,true));
        Disk.Write(BackupPath(id), before);
        foreach (var note in archive.Notes) Disk.Write(Path.Combine(next, note.PageID + ".json"), note);
        Disk.Write(Path.Combine(next, "page-names.json"), archive.PageNames);
        // Windows 不支持交换两个非空目录。整套写好后只原子替换指针，断电前后都能读到完整的一套。
        // 旧备份没有归档字段，需沿用本机归档。显式空数组表示恢复到空的归档列表。
        var nextShelf = Directory.CreateDirectory(Path.Combine(next,"filed-pages")).FullName;
        foreach (var entry in archive.FiledPages ?? before.FiledPages!)
            Disk.Write(Path.Combine(nextShelf,entry.Id.ToString("D")+".json"),entry);
        Disk.Write(Pointer, new Generation(id,HasShelf:true));
        shelf = nextShelf;
        folder = next;
        return archive;
    }
}
