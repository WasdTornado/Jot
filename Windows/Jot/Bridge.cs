using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace Jot;

internal sealed partial class EditorWindow
{
    private Archive? preview;
    private string? token;

    private void Post(object message)
    {
        if (!closing && web.CoreWebView2?.Source == Origin)
            web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(message,Disk.Json));
    }

    private async void Receive(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (e.Source != Origin || closing) return;
        string? id = null, type = null;
        try
        {
            var message = JsonNode.Parse(e.WebMessageAsJson,documentOptions:new() { MaxDepth=220 })!.AsObject();
            id = message["requestID"]?.GetValue<string>();
            type = message["type"]!.GetValue<string>();
            var p = message["payload"]?.AsObject() ?? [];
            if (type == "flushResult")
            {
                CompleteClose(id,message["ok"]?.GetValue<bool>() == true);
                return;
            }
            sessionApproved = false;
            object? result;
            if (type == "checkForUpdates") { await CheckUpdate(); result=null; }
            else if (type is "exportMarkdown" or "exportAll" or "exportArchive" or "chooseArchive" or "chooseRecoveryArchive")
            {
                if (modal) throw new InvalidOperationException("已有文件对话框打开。");
                modal = true;
                try { result = await Dispatcher.InvokeAsync(() => Files(type,p)); }
                finally { modal = false; }
            }
            else if (type == "beginDrag") result = await Dispatcher.InvokeAsync(() => Dispatch("beginDrag",p));
            else result = Dispatch(type,p);
            if (id != null) Post(new { type=type+"Result", requestID=id, ok=true, payload=result });
        }
        catch (Exception ex)
        {
            if (type == "ready") { loading=false; ready=true; }
            if (id != null) Post(new { type=type+"Result", requestID=id, ok=false, error=ex.Message });
        }
    }

    private object? Dispatch(string type, JsonObject p)
    {
        string Field(string key) => p[key]!.GetValue<string>();
        string PageID() => Field("pageID");
        switch (type)
        {
            case "ready":
                var loaded = notes.Load(settings["pageID"]!.GetValue<string>());
                bool firstUse = !File.Exists(notes.PreferencesPath) && loaded.Snapshot == null &&
                    !pages.Any(page => File.Exists(Path.Combine(root,"notes",page.Id + ".json"))) &&
                    !File.Exists(Path.Combine(root,"current.json"));
                return new { loaded.Snapshot, loaded.Recovered, settings, hotKeyError, floating, firstUse };
            case "editorReady":
                if (!ready || loading)
                {
                    ready=true; loading=false; FocusContent(); UpdateGlass();
                    if (qa==null && settings["autoUpdate"]?.GetValue<bool>()==true) _=CheckUpdate(true);
                }
                else if (IsVisible && IsActive) web.Focus();
                break;
            case "loadPage": return notes.Load(PageID());
            case "listPages": return pages.Select(Overview).ToArray();
            case "save": return notes.Save(p.Deserialize<Note>(Disk.Json)!);
            case "checkpoint": notes.Checkpoint(PageID()); break;
            case "listHistory": return notes.History(PageID());
            case "refreshWidget": strip?.Refresh(Guid.Parse(Field("request"))); break;
            case "listFiledPages": return notes.FiledPages();
            case "deleteFiledPage": notes.DeleteFiledPage(Guid.ParseExact(Field("id"),"D")); break;
            case "turnPage": return notes.TurnPage(PageID(),p["expectedRevision"]!.GetValue<long>(),Field("title"));
            case "restoreFiledPage": return notes.RestoreFiledPage(PageID(),p["expectedRevision"]!.GetValue<long>(),
                Guid.ParseExact(Field("id"),"D"),p["undo"]?.GetValue<bool>() ?? false);
            case "restoreHistory": return notes.RestoreHistory(PageID(),Field("backupID"),p["expectedRevision"]!.GetValue<long>());
            case "setSettings":
                SavePreferences(p.DeepClone().AsObject(), fromWeb: true);
                break;
            case "keyCapture": recordingKey=p["active"]!.GetValue<bool>(); break;
            case "setShortcut": return SetKey(Field("action"),p["key"]!);
            case "setHotKey": return SetKey("global",p);
            case "loginStatus": return Login();
            case "setLoginItem": return Login(p["enabled"]!.GetValue<bool>());
            case "previewSkin": break;
            case "beginDrag":
                if (Desktop.GetAsyncKeyState(1) < 0)
                {
                    var before = PointToScreen(new Point());
                    Desktop.ReleaseCapture();
                    Desktop.SendMessage(hwnd,0x0112,0xF012,0);
                    if ((PointToScreen(new Point())-before).Length > 0) SetFloating(true);
                }
                break;
            case "toggleWindowMode": SetFloating(!floating); break;
            case "collapseNote": if (NoteOpen) RequestClose(false,true,true); break;
            case "hide": RequestClose(false,true); break;
            case "quit": RequestClose(true,false); break;
            case "discardArchive": token=null; preview=null; break;
            case "restoreArchive":
                if (preview == null || token == null || Field("token") != token) throw new InvalidDataException("请重新预览备份。");
                var restored = notes.Restore(preview);
                settings["pageNames"] = JsonSerializer.SerializeToNode(restored.PageNames);
                token = null; preview = null;
                return restored;
            default: throw new InvalidDataException("不支持的本地操作。");
        }
        return null;
    }

    private object Overview(Page page)
    {
        try { return new { pageID=page.Id, notes.Load(page.Id).Snapshot }; }
        catch (Exception ex) { return new { pageID=page.Id, error=ex.Message }; }
    }

    private static string Clean(string name)
    {
        foreach (var c in Path.GetInvalidFileNameChars()) name = name.Replace(c,'_');
        name = name.Trim().TrimEnd('.');
        return string.IsNullOrEmpty(name) ? "Jot" : name;
    }

    private object? Files(string type, JsonObject p)
    {
        if (type is "chooseArchive" or "chooseRecoveryArchive")
        {
            if (type == "chooseArchive")
            {
                var dialog = new OpenFileDialog { Filter="Jot 备份|*.json" };
                if (dialog.ShowDialog(this) != true) return null;
                preview = Archive.ReadFile(dialog.FileName);
            }
            else
            {
                preview = notes.Recovery();
                preview.Validate();
            }
            token = Guid.NewGuid().ToString("N");
            return new { token, archive=preview };
        }
        if (type == "exportAll")
        {
            var dialog = new OpenFolderDialog { Title="选择七页 Markdown 的保存位置" };
            if (dialog.ShowDialog(this) != true) return null;
            var folder = Path.Combine(dialog.FolderName,"Jot-"+DateTime.Now.ToString("yyyyMMdd-HHmmss-fff"));
            if (Directory.Exists(folder)) throw new IOException("导出目录已存在。");
            Directory.CreateDirectory(folder);
            foreach (var file in p["files"]!.AsArray())
                File.WriteAllText(Path.Combine(folder,Clean(file!["name"]!.ToString())),file["text"]!.ToString());
            return null;
        }
        var json = type == "exportArchive";
        var save = new SaveFileDialog { Filter=json ? "Jot 备份|*.json" : "Markdown|*.md",
            FileName=json ? $"Jot-{DateTime.Now:yyyyMMdd}.json" : Clean(p["name"]!.ToString()) };
        if (save.ShowDialog(this) == true)
        {
            if (json) Disk.Write(save.FileName,notes.Export());
            else Disk.Replace(save.FileName,System.Text.Encoding.UTF8.GetBytes(p["text"]!.GetValue<string>()));
        }
        return null;
    }
}
