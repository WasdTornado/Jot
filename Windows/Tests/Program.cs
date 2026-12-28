using Jot;
using System.Text.Json.Nodes;

var root = Directory.CreateTempSubdirectory("jot-");
void Check(bool pass, string label)
{
    if (!pass) throw new Exception(label);
    Console.WriteLine("通过 " + label);
}
void Reject(Action action, string label)
{
    try { action(); }
    catch (Exception e) when (e is IOException or InvalidDataException or UnauthorizedAccessException or System.Text.Json.JsonException)
    { Check(true, label); return; }
    throw new Exception(label);
}
try
{
    Check(EdgeMotion.ShowRail(true,false,false,false,false),"主窗开着或置顶不隐藏已启用的贴边条");
    Check(EdgeMotion.ShowRail(true,false,false,true,false),"从托盘打开主窗不闪隐藏贴边条");
    Check(!EdgeMotion.ShowRail(true,false,true,true,false) && !EdgeMotion.ShowRail(true,false,true,false,true),
        "纸角展开和回收期间临时隐藏贴边条");
    Check(EdgeMotion.ShowRail(true,false,true,false,false),"从圆点展开完毕后恢复贴边条");
    Check(!EdgeMotion.ShowRail(false,false,false,false,false) && !EdgeMotion.ShowRail(true,true,false,false,false),
        "明确关闭或全屏应用占用时不显示贴边条");
    var tray = new TrayGesture();
    var workArea = new System.Drawing.Rectangle(0,0,2880,1704);
    var menuSize = new System.Drawing.Size(422,360);
    var menuPoint = TrayMenuPlacement.Locate(workArea, new(2295,1752), menuSize, 2);
    Check(menuPoint.X + menuSize.Width / 2 == 2323 && menuPoint.Y + menuSize.Height == 1696,
        "托盘菜单中心偏右 14 DIP，底边高于任务栏 4 DIP");
    foreach (var dpi in new[]{1d,1.25,1.5,2})
    {
        var screenArea = new System.Drawing.Rectangle(-1920,-120,1920,1080);
        var size = new System.Drawing.Size((int)(211*dpi),(int)(180*dpi));
        var rightMenu = TrayMenuPlacement.Locate(screenArea,new(-5,980),size,dpi);
        var leftMenu = TrayMenuPlacement.Locate(screenArea,new(-1916,-140),size,dpi);
        var overflow = TrayMenuPlacement.Locate(screenArea,new(-540,740),size,dpi);
        Check(screenArea.Contains(new System.Drawing.Rectangle(rightMenu,size)) &&
            screenArea.Contains(new System.Drawing.Rectangle(leftMenu,size)) &&
            leftMenu.Y>screenArea.Top && overflow.Y+size.Height<740,
            $"托盘菜单在负坐标副屏两端及折叠区可见，缩放 {dpi}");
    }
    using var signer = System.Security.Cryptography.ECDsa.Create(System.Security.Cryptography.ECCurve.NamedCurves.nistP256);
    var keyText = signer.ExportSubjectPublicKeyInfoPem();
    byte[] installer = [1,2,3,4,5];
    var checksum = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(installer));
    var signed = signer.SignData(System.Text.Encoding.UTF8.GetBytes($"Jot-Windows-x64\n0.4.1\n5\n{checksum}"),
        System.Security.Cryptography.HashAlgorithmName.SHA256);
    var feed = new WindowsRelease("0.4.1",5,checksum,Convert.ToBase64String(signed));
    Check(feed.IsNewer(keyText,new Version(0,4,0)) && !feed.IsNewer(keyText,new Version(0,4,1,0)) &&
        !feed.IsNewer(keyText,new Version(0,5,0)), "只提示有签名的较新版本");
    Reject(() => (feed with { Version="0.5.0" }).IsNewer(keyText,new Version(0,4,0)), "拒绝伪造版本");
    Reject(() => (feed with { Sha256=new string('0',64) }).IsNewer(keyText,new Version(0,4,0)), "拒绝篡改更新摘要");
    Check(feed.InstallerPath == "downloads/0.4.1/Jot-Windows-x64.msi", "已签版本对应不可变下载路径");
    Reject(() => { _ = (feed with { Version="../outside" }).InstallerPath; }, "版本不能越出下载目录");
    var packagePath = Path.Combine(root.FullName,"Jot.msi");
    await feed.CopyVerified(new MemoryStream(installer),packagePath,default);
    Check(File.ReadAllBytes(packagePath).SequenceEqual(installer),"校验通过后才交付安装包");
    foreach(byte[] invalid in new byte[][] { [1,2], [1,2,3,4,5,6], [1,2,3,4,0] })
    {
        var badPath = Path.Combine(root.FullName,"bad.msi");
        Reject(()=>feed.CopyVerified(new MemoryStream(invalid),badPath,default).GetAwaiter().GetResult(),"拒绝截断、超长或内容被替换的安装包");
        Check(!File.Exists(badPath),"无效安装包不保留");
    }
    Check(TrayGesture.WaitForShell("Shell_TrayWnd",false,false) && TrayGesture.WaitForShell("Shell_SecondaryTrayWnd",true,true),
        "主副屏托盘操作等待系统消息，长按不提前收起");
    Check(!TrayGesture.WaitForShell("Shell_TrayWnd",true,false),"点任务栏空白处松手后仍可失焦收起");
    Check(TrayGesture.WaitForShell("TopLevelWindowForOverflowXamlIsland",true,false) && TrayGesture.WaitForShell("NotifyIconOverflowWindow",true,false),
        "折叠区展开时保留便签");
    Check(!TrayGesture.WaitForShell("Notepad",false,true),"普通应用失焦不等待托盘");
    tray.Press(false);
    Check(tray.Release(false)==TrayAction.Open, "托盘从隐藏状态打开便签");
    tray.Press(true);
    Check(tray.Release(false)==TrayAction.None,"按下后因失焦已经收起，松手不再打开");
    tray.Press(true);
    Check(tray.Release(true)==TrayAction.Hide,"按下后仍可见，置顶及自由移动窗口也收起");
    tray.Press(false);
    Check(tray.Release(true)==TrayAction.None,"按住期间其他入口已打开，不再反向切换");
    Check(tray.Release(true)==TrayAction.Hide,"键盘激活托盘仅发抬键时仍可收起");
    var store = new Notes(root.FullName);
    var note = Note.Empty("page-1") with { Revision = 2,
        Document = JsonNode.Parse("""{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"日常中文"}]}]}""")!.AsObject() };
    Check(store.Load("page-1").Snapshot == null, "新建空页");
    Check(FoldPreview.Read(Note.Empty("page-1").Document).Title=="空白便签","折叠预览空白标题与 Mac 一致");
    var digest = FoldPreview.Read(JsonNode.Parse("""
      {"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"清单"}]},
      {"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":true},"content":[{"type":"paragraph","content":[{"type":"text","text":"已买"}]}]},
      {"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph","content":[{"type":"text","text":"买花"}]}]}]}]}
      """)!.AsObject());
    Check(digest.Remaining==1 && digest.Title=="清单" && digest.Lines.SequenceEqual(["买花"]),"折叠条试读仅展示未完成的待办");
    Check(FoldPreview.Read(Note.Empty("page-1").Document).Lines.Length==0,"空白页折叠不生成示例内容");
    Check(digest.Indices.SequenceEqual([1]),"摘要序号包含前面的已完成项");
    var multiline = FoldPreview.Read(JsonNode.Parse("""
      {"type":"doc","content":[{"type":"taskList","content":[
        {"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph","content":[
          {"type":"text","text":"带相机"},{"type":"hardBreak"},{"type":"hardBreak"},{"type":"text","text":"提前充电"}]}]},
        {"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph","content":[{"type":"hardBreak"}]}]}]}]}
      """)!.AsObject(), 15);
    Check(multiline.Lines.SequenceEqual(["带相机 提前充电","未命名待办"]), "同一待办的续行用空格分隔，空行不增加待办");
    Check(multiline.Remaining==2 && multiline.Indices.SequenceEqual([0,1]) && multiline.Revision==15, "续行保留待办计数、勾选索引和版本");
    var bodyPreview = FoldPreview.Read(JsonNode.Parse("""
      {"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"日程"},{"type":"hardBreak"},
        {"type":"text","text":"上午出发"}]},{"type":"paragraph","content":[{"type":"text","text":"第三行"}]}]}
      """)!.AsObject());
    Check(bodyPreview.Title=="日程" && bodyPreview.Lines.SequenceEqual(["上午出发"]), "正文续行分为标题和第二行，保持折叠预览行数");
    store.Save(note);
    var shelfRoot = Path.Combine(root.FullName,"filing");
    var filing = new Notes(shelfRoot);
    filing.Save(note);
    Reject(() => filing.TurnPage("page-1",1,"旧页"), "版本过期不能清空新页");
    Reject(() => filing.TurnPage("page-1",2,"  "), "归档名不能为空");
    var turn = filing.TurnPage("page-1",2,"  项目记录  ");
    var filed = new Notes(shelfRoot).FiledPages().Single();
    Check(filed.Id == turn.Id && filed.Title == "项目记录" && JsonNode.DeepEquals(note.Document,filed.Snapshot.Document)
        && turn.Snapshot.Revision == 3 && JsonNode.DeepEquals(turn.Snapshot.Document,Note.Empty("page-1").Document),
        "归档保留正文，原圆点腾空并递增版本");
    Reject(() => filing.TurnPage("page-1",3,"空页"),"不归档空白页");
    Reject(() => filing.RestoreFiledPage("page-2",0,turn.Id,false),"归档不可恢复到其他页");
    var latest = note with { Revision = 4, Document = note.Document.DeepClone().AsObject() };
    latest.Document["content"]![0]!["content"]![0]!["text"]="刚写的内容";
    filing.Save(latest);
    Reject(() => filing.RestoreFiledPage("page-1",3,turn.Id,true),"撤销前检查最新版本");
    var undone = filing.RestoreFiledPage("page-1",4,turn.Id,true);
    Check(undone.Revision == 5 && JsonNode.DeepEquals(undone.Document, note.Document)
        && JsonNode.DeepEquals(filing.FiledPages().Single().Snapshot.Document,latest.Document),"撤销时先保留新写入的正文");
    Reject(() => filing.RestoreFiledPage("page-1",5,turn.Id,true),"不可重复撤销");
    var previous = filing.FiledPages().Single();
    filing.Restore(filing.Export() with { FiledPages = null });
    Check(filing.FiledPages().Single().Id == previous.Id,"导入七页备份保留本机归档");
    filing.RestoreFiledPage("page-1",5,previous.Id,false);
    Check(filing.FiledPages().Count == 2, "从列表恢复仍保留源归档和恢复前副本");

    var full = filing.Export();
    Check(full.FiledPages?.Length == 2, "完整备份包含归档");
    Reject(()=>filing.Restore(full with { FiledPages=[previous,previous] }),"拒绝重复的归档编号");
    Reject(()=>filing.Restore(full with { FiledPages=[previous with {Title=new string('字',81)}] }),"拒绝超长归档名");
    Reject(()=>filing.Restore(full with { FiledPages=[previous with {Snapshot=latest with {PageID="page-9"}}] }),"拒绝无效归档来源");
    filing.Restore(full with {FiledPages=[]});
    Check(new Notes(shelfRoot).FiledPages().Count==0 && filing.Recovery().FiledPages?.Length==2,"显式空数组清空归档，回退副本保留原归档");
    filing.Restore(filing.Recovery());
    var restoredShelf = new Notes(shelfRoot);
    restoredShelf.DeleteFiledPage(previous.Id);
    Check(restoredShelf.FiledPages().Count==1 && restoredShelf.FiledPages()[0].Id!=previous.Id,"重开后只删除指定归档");
    Reject(()=>restoredShelf.DeleteFiledPage(previous.Id),"不能重复删除归档");
    var activeSet = Disk.Read<JsonObject>(Path.Combine(shelfRoot,"current.json"))["id"]!.GetValue<Guid>();
    var broken = Path.Combine(shelfRoot,"sets",activeSet.ToString("N"),"filed-pages",Guid.NewGuid()+".json");
    File.WriteAllText(broken,"{");
    Check(restoredShelf.FiledPages().Count==1,"单份归档损坏不影响其他项目浏览");
    Reject(()=>restoredShelf.Export(),"有坏归档时拒绝导出不完整备份");
    Reject(()=>restoredShelf.Restore(full),"有坏归档时阻止恢复覆盖");
    Check(File.Exists(broken) && restoredShelf.FiledPages().Count==1,"备份检查失败后原目录不变");
    var lockedRoot = Path.Combine(root.FullName,"locked");
    var lockedStore = new Notes(lockedRoot);
    lockedStore.Save(note);
    using (File.Open(Path.Combine(lockedRoot,"notes","page-1.json"),FileMode.Open,FileAccess.Read,FileShare.Read))
        Reject(()=>lockedStore.TurnPage("page-1",2,"不可写"),"新页无法落盘时归档失败");
    Check(lockedStore.FiledPages().Count == 0 && lockedStore.Load("page-1").Snapshot!.Revision == 2,"换页失败回滚，原页仍在");
    Reject(() => store.Save(Note.Empty("page-1")), "旧请求不能覆盖新版本");
    var loaded = new Notes(root.FullName).Load("page-1").Snapshot!;
    Check(loaded.Revision == 2 && JsonNode.DeepEquals(loaded.Document, note.Document), "关闭重开保留中文和版本");
    Reject(() => store.Load("../other"), "拒绝越界页 ID");
    var path = Path.Combine(root.FullName, "notes", "page-1.json");
    var original = File.ReadAllText(path);
    File.WriteAllText(path, """{"schemaVersion":2}""");
    Reject(() => store.Save(note with { Revision = 3 }), "不覆盖未来版本");
    Check(File.ReadAllText(path) == """{"schemaVersion":2}""", "未来文件保持原样");
    File.WriteAllText(path, "{");
    Reject(() => store.Load("page-1"), "损坏时阻止载入");
    File.WriteAllText(path, original);
    using (File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read))
        Reject(() => store.Save(note with { Revision = 3 }), "磁盘锁定不确认");
    Check(File.ReadAllText(path) == original, "写入失败保留原文件");
    store.Save(Note.Empty("page-1") with { Revision = 3 });
    var restored = store.RestoreHistory("page-1", store.History("page-1").Single().Id, 3);
    Check(restored.Revision == 4 && JsonNode.DeepEquals(restored.Document, note.Document), "历史恢复生成新版本");
    File.WriteAllText(path, "{");
    Check(store.Load("page-1").Recovered && Directory.GetFiles(Path.GetDirectoryName(path)!, "corrupt-*").Length == 1, "损坏保留原件并恢复");
    File.WriteAllText(path, """{"schemaVersion":99}""");
    Reject(() => store.Load("page-1"), "已有历史也不回滚未知格式");
    File.WriteAllText(path, original.Replace("paragraph","broken"));
    Check(store.Load("page-1").Recovered, "节点损坏也能找回旧版");
    store.SavePreferences(new JsonObject { ["pageNames"]=new JsonObject { ["page-1"]="第三页" } });
    var all = store.Export();
    Reject(() => store.Restore(all with { Notes = [note] }), "拒绝不完整备份");
    store.Restore(all with { PageNames = new() { ["page-2"] = "新页" } });
    var reopened = new Notes(root.FullName);
    Check(reopened.Names["page-2"] == "新页" && reopened.Export().Notes.Length == 7, "整套恢复及重开");
    reopened.Restore(reopened.Recovery());
    Check(reopened.Names["page-1"] == "第三页", "找回上次恢复前的整套便签");
    var settingsPath = Path.Combine(root.FullName,"settings.json");
    var updatedPrefs = new JsonObject { ["pageNames"]=new JsonObject { ["page-1"]="新名字" }, ["pinned"]=true };
    var previousPrefs = File.ReadAllText(settingsPath);
    using (File.Open(settingsPath,FileMode.Open,FileAccess.Read,FileShare.Read))
        Reject(()=>reopened.SavePreferences(updatedPrefs),"锁定设置时拒绝改名");
    Check(new Notes(root.FullName).Names["page-1"]=="第三页" && File.ReadAllText(settingsPath)==previousPrefs,
        "设置写入失败，旧页名和偏好均未改变");
    reopened.SavePreferences(updatedPrefs);
    Check(new Notes(root.FullName).Export().PageNames["page-1"]=="新名字","重试后重启与导出使用已提交页名");
    var key = new Key(74,3,"Ctrl+Alt+J");
    var append = new Key(74,7,"Ctrl+Alt+Shift+J");
    Check(key.AppendKey()==append && append.AppendKey()==null,"仅未包含 Shift 的全局快捷键派生快速追加");
    var assigned = new JsonObject { ["search"]=System.Text.Json.JsonSerializer.SerializeToNode(append,Disk.Json) };
    Reject(()=>key.ValidateShortcut(assigned,"global",key),"全局改键拒绝覆盖本地组合的快速追加");
    Reject(()=>append.ValidateShortcut(new JsonObject{ ["search"]=null },"search",key),"本地改键拒绝占用快速追加");
    Check(key.AppendConflict(assigned),"旧配置冲突时保留显式快捷键");
    Check(!key.AppendConflict(new JsonObject()),"改走冲突键后可重新注册追加");
    var motion = new EdgeMotion();
    motion.Point(0, 0);
    motion.Advance(20);
    motion.Point(2,20);
    motion.Advance(97);
    Check(motion.Visible == 0 && motion.Amount > 0, "中途换页仍完整收回 78 ms");
    motion.Advance(98);
    Check(motion.Visible == 2 && motion.Amount == 0, "收回后开始展开新页");
    motion = new EdgeMotion();
    motion.Point(0, 0);
    motion.Advance(165);
    Check(motion.Pose == new Pose(-69, -124, -18), "第一张稳态 −18°");
    motion.Point(2, 165);
    motion.Point(6, 198);
    motion.Advance(242);
    Check(motion.Visible == 0 && motion.Target == 6, "先退旧页");
    motion.Advance(243);
    Check(motion.Visible == 6 && motion.Amount == 0, "仅接入最新目标");
    motion.Advance(408);
    Check(motion.Pose == new Pose(-69, -16, -18), "最后一张稳态");
    motion.Point(3, 409, true);
    Check(motion.Visible == 3 && motion.Amount == 1, "减少动态直接切换");
    foreach (var dpi in new[] { 1, 1.25, 1.5, 2 })
        Check(EdgeMotion.Index(54 * dpi, dpi) == 6 && EdgeMotion.Index(-54 * dpi, dpi) == 0, $"缩放 {dpi} 圆点映射");
    var area = new System.Drawing.Rectangle(-2400, 60, 2400, 1440);
    var left = Dock.Snap(area, new(-2392, 420), "second");
    Check(left.Side == Edge.Left && left.Fraction == .25, "负坐标副屏左侧吸附");
    var bounds = left.Place(area, 1.5, 480, 400);
    Check(bounds.Left == -2370 && bounds.Top == 120, "便签贴左并与圆点居中");
    var top = Dock.Snap(area, new(-1200, 69), "second");
    Check(top.Side == Edge.Top && top.Place(area, 2, 480, 478).Location == new System.Drawing.Point(-1680, 100), "上沿横排与下方展开");
    var last = new RailCurve(0,Edge.Top).Hold(new(-1092,65),2,54,area);
    Check(RailSnap.Release(last, area, 2, "second", false).Target == top, "拖住末尾圆点时不跳到中点");
    var right = Dock.Snap(area, new(-3, 1490), "second");
    Check(right.Side == Edge.Right && right.Anchor(area, 2).Y == 1374, "贴角时七点不能超出工作区");
    Check(area.Contains(right.Place(area, 2, 1800, 900)), "超大便签适应工作区");
    Check(right.Place(area, 2, 516, 371).Size == new System.Drawing.Size(1032,742), "用户尺寸按目标 DPI 还原");
    var held = new RailCurve(0,Edge.Right).Hold(new(-1200,588),2,54,area);
    Check(held == new RailPose(-1200,480,0), "竖条拖离右侧后跟手，保持按住的末点");
    var toTop = RailSnap.Release(held, area, 2, "second", false);
    Check(toTop.Target.Side == Edge.Top && toTop.End == new RailPose(-1200,71,-90), "松手才选择最近的上边并转为横向");
    Check(toTop.At(0) == held && toTop.At(1) == toTop.End, "吸附从实际松手处到达圆点停靠位置");
    var settled=RailSnap.Release(new RailPose(-1200,72,-90),area,2,"second",false);
    Check(settled.Progress(0)==1 && settled.CurlAt(0)==0, "沿顶部微调仅差一个像素时立即可再次拖出");
    var middle = toTop.At(toTop.Progress(toTop.Duration/2));
    Check(middle.Y is > 71 and < 275 && middle.Angle is > -90 and < 0, "位置与转向一起减速");
    var across = new RailCurve(0,Edge.Top).Hold(new(-2181,1180),1.5,-54,area);
    Check(across == new RailPose(-2100,1180,-90), "顶部横条拖离后仍保持横向");
    var toLeft = RailSnap.Release(across, area, 1.5, "second", true);
    Check(toLeft.Target.Side == Edge.Left && toLeft.Progress(0,true) == 1, "减少动态直接到左边");
    Check(RailSnap.Release(new(-135,1400,0),area,1,"second",false).Target.Side == Edge.Right, "靠近底部也只吸附到允许的三边");
    var fromCorner = new RailPose(-560,780,0);
    var beside = fromCorner.Follow(right, area, 2, 480, 478);
    Check(beside.Location == new System.Drawing.Point(-1546,302), "从角落拖回工作区后便签重新对齐悬浮条中心");
    Check(held.Follow(right, area, 2, 480, 478, top, 1) == top.Place(area, 2, 480, 478), "吸附最后一帧与重新打开的便签对齐");
    var nearCorner = new RailCurve(0,Edge.Right).Hold(new(-2260,240),2,54,area);
    Check(RailSnap.Release(nearCorner, area, 2, "second", true).Target.Side == Edge.Top, "根据条带中心选边，按住的末点不改变结果");
    Check(toTop.Progress(-1) == 0 && toTop.Progress(1000) == 1, "动画延迟或跳帧仍在起点与终点之间");
    Check(RailCurve.Curl(4)==0 && RailCurve.Curl(14)==.5 && RailCurve.Curl(24)==1, "离边四像素内保持长条，二十四像素闭合");
    Check(RailCurve.Advance(0,1,18)==.2 && RailCurve.Advance(1,0,100)==0, "快速拖动限制卷曲速度");
    var ring = new RailCurve(1, Edge.Right);
    var ends = (ring.Offset(-63),ring.Offset(63));
    Check(Math.Abs(ends.Item1.Y-ends.Item2.Y)<.001 && ends.Item1.X==ends.Item2.X, "圆环首尾闭合");
    foreach (var edge in new[] {Edge.Top,Edge.Left,Edge.Right})
    foreach (var curl in new[] {0d,.4,1d})
    {
        var regrab = new RailCurve(curl,edge);
        var (sin,cos)=Math.SinCos(-37*Math.PI/180);
        Check(Enumerable.Range(-3,7).All(i=>{
            var d=regrab.Offset(i*18);
            double offset=regrab.GrabAt(d.X*cos-d.Y*sin,d.X*sin+d.Y*cos,-37);
            return Math.Abs(offset-i*18)<.01;
        }), $"从{edge}吸附途中重新抓取七点，曲率 {curl}");
    }
    var dots = Enumerable.Range(-3,7).Select(i=>ring.Offset(i*18)).ToArray();
    Check(dots.Distinct().Count()==7 && dots.All(d=>Math.Abs(double.Hypot(d.X,d.Y)-63/Math.PI)<.001), "七个圆点在同一个环上等距排列");
    var line = new RailCurve(0, Edge.Right);
    Check(line.Offset(-54)==new System.Drawing.PointF(0,-54) && line.Offset(54)==new System.Drawing.PointF(0,54), "展开时保留页序");
    var closed = ring.Hold(new(-1200,680),2,54,area);
    Check(Math.Abs(closed.Y+dots[6].Y*2-680)<.001, "卷曲时抓住第七点不跳位");
    var nextToRing=ring.NoteAnchor(closed,2).Follow(right,area,2,400,360);
    Check(closed.X-nextToRing.Right>60,"便签跟随后为完整圆环留出间距");
    var landing=RailSnap.Release(closed,area,2,"second",false,1);
    Check(landing.CurlAt(0)==1 && landing.CurlAt(1)<1 && landing.CurlAt(340)==0, "松手就开始展开，贴边时完全伸直");
    Check(RailCurve.Spring(30)>0 && RailCurve.Spring(95)<0 && RailCurve.Spring(210)==0, "压缩、回弹并停止");
    Check(RailSkins.Parse(null)==RailSkin.Classic && RailSkins.Parse("none")==RailSkin.Classic &&
        RailSkins.Parse("strawberry")==RailSkin.Strawberry && RailSkins.Parse("vanilla")==RailSkin.Vanilla,"悬浮条三种皮肤与升级回退");
    var missingRoot = Path.Combine(root.FullName,"missing-restored-page");
    var missingStore = new Notes(missingRoot);
    missingStore.Save(note);
    var safeCopy = missingStore.Export();
    missingStore.Restore(safeCopy);
    string activeFolder = Directory.GetDirectories(Path.Combine(missingRoot,"sets")).Single();
    File.Delete(Path.Combine(activeFolder,"page-1.json"));
    Reject(()=>missingStore.Load("page-1"),"恢复后的正文文件缺失不得当成空白页");
    Reject(()=>missingStore.Export(),"缺页不得导出伪完整备份");
    Reject(()=>missingStore.Restore(safeCopy),"恢复前缺页时阻止覆盖");
    var namesRoot = Path.Combine(root.FullName,"missing-restored-names");
    var namesStore = new Notes(namesRoot);
    namesStore.Restore(safeCopy with { PageNames = new() { ["page-1"]="新页名" } });
    File.Delete(Path.Combine(Directory.GetDirectories(Path.Combine(namesRoot,"sets")).Single(),"page-names.json"));
    Reject(()=>namesStore.Export(),"恢复目录缺少页名文件不得导出空页名");
    Reject(()=>namesStore.Restore(safeCopy),"恢复前缺少页名时阻止覆盖");
    namesStore.SavePreferences(new JsonObject { ["pageNames"]=new JsonObject { ["page-1"]="最新页名" } });
    Check(namesStore.Export().PageNames["page-1"]=="最新页名","同一套资料已有独立保存的页名时仍能正常备份");
    var recoveryRoot = Path.Combine(root.FullName,"pointer");
    var restoredStore = new Notes(recoveryRoot);
    restoredStore.Save(note);
    restoredStore.Restore(restoredStore.Export());
    restoredStore.Save(note with { Revision=8 });
    var pointer = Path.Combine(recoveryRoot,"current.json");
    File.Delete(pointer);
    Reject(() => new Notes(recoveryRoot), "整套恢复后丢失指针不可静默退回旧目录");

    var historyRoot = Path.Combine(root.FullName,"history");
    var versions = new Notes(historyRoot);
    versions.Save(note);
    versions.Checkpoint(note.PageID);
    versions.Save(note with { Revision=3 });
    versions.Checkpoint(note.PageID);
    var file = Path.Combine(historyRoot,"notes","page-1.json");
    var oldest = Path.Combine(historyRoot,"notes","backups",note.PageID,versions.History(note.PageID).Last().Id);
    File.WriteAllText(file,"{");
    using (File.Open(oldest,FileMode.Open,FileAccess.Read,FileShare.None))
    {
        Check(versions.Load(note.PageID).Snapshot?.Revision==3,"旧历史被锁定仍从最新完好版本恢复");
        Check(versions.History(note.PageID).Length==1,"列表跳过被占用的单份历史");
        for(int i=0;i<10;i++) versions.Checkpoint(note.PageID);
        Check(versions.History(note.PageID).Length==10,"旧历史被锁定不阻塞新备份");
    }
    versions.Checkpoint(note.PageID);
    Check(versions.History(note.PageID).Length==10,"解锁后重新清理多余的历史");
    var legacyPath = Path.Combine(root.FullName,"legacy");
    var legacy = new Notes(legacyPath);
    Disk.Write(Path.Combine(legacyPath,"notes","page-names.json"),new Dictionary<string,string>{{"page-2","原有页名"}});
    Disk.Write(legacy.PreferencesPath, new { pinned=false });
    Check(legacy.Names["page-2"]=="原有页名","旧版设置继续读取独立的页名文件");
    legacy.Restore(legacy.Export());
    var legacyPointer = Path.Combine(legacyPath,"current.json");
    var gen = Disk.Read<JsonObject>(legacyPointer);
    gen.Remove("initial");
    Disk.Write(legacyPointer,gen);
    Check(new Notes(legacyPath).Names["page-2"]=="原有页名","兼容旧版整套恢复记录");
    foreach (string schema in new[]{"2147483648","1e80","\"2\"","null"})
    {
        var future = "{\"schemaVersion\":"+schema+"}";
        File.WriteAllText(file,future);
        Reject(()=>versions.Save(note with {Revision=4}),"未知版本拒绝覆盖 "+schema);
        Check(File.ReadAllText(file)==future,"未知版本原件未改动 "+schema);
    }
    foreach(var edge in new[]{Edge.Left,Edge.Right,Edge.Top})
    foreach(int scale in new[]{1,2})
    {
        var curve=new RailCurve(1,edge);
        var desk=new System.Drawing.Rectangle(-1440*scale,0,1440*scale,900*scale);
        double Pull(int distance)
        {
            int d=(distance+7)*scale;
            var cursor=edge==Edge.Top ? new System.Drawing.Point(-720*scale,d) :
                new System.Drawing.Point(edge==Edge.Left?desk.Left+d:-d,450*scale);
            var pose=curve.Hold(cursor,scale,0,desk);
            return edge==Edge.Top?pose.Y:edge==Edge.Left?pose.X-desk.Left:-pose.X;
        }
        Check(Enumerable.Range(24,100).All(d=>Pull(d+1)>Pull(d)), $"从 {edge} 拖出圆环不滞留，缩放 {scale}");
    }

    var baseDefaults = JsonNode.Parse("""
      {"guideSeen":false,"hoverDelay":240,"autoUpdate":false,"edgeEnabled":true,"edgeSkin":"classic",
       "pageNames":{},"hideCompleted":false,"pageID":"page-1","theme":"system","skin":"default",
       "fontFamily":"auto","decorations":true,"fontSize":16,"pinned":false,"reduceTransparency":false,
       "usageStatistics":true,"windowWidth":480,"windowHeight":468,
       "hotKey":{"keyCode":74,"modifiers":3,"label":"Ctrl+Alt+J"},
       "shortcuts":{
         "search":{"keyCode":70,"modifiers":2,"label":"Ctrl+F"},
         "previous":{"keyCode":37,"modifiers":3,"label":"Ctrl+Alt+←"},
         "next":{"keyCode":39,"modifiers":3,"label":"Ctrl+Alt+→"},
         "export":{"keyCode":69,"modifiers":6,"label":"Ctrl+Shift+E"}}}
      """)!.AsObject();
    var mergedLegacy = Preferences.Load(baseDefaults, JsonNode.Parse("""
      {"pinned":true,"edgeSkin":"none","skin":"invalid","fontSize":99,"windowWidth":480,"windowHeight":478,
       "dock":{"side":0,"fraction":-3,"device":""},"namesFolder":"notes"}
      """)!.AsObject());
    Check(mergedLegacy["pinned"]!.GetValue<bool>() &&
        mergedLegacy["pageID"]!.GetValue<string>() == "page-1" &&
        mergedLegacy["edgeSkin"]!.GetValue<string>() == "classic" &&
        mergedLegacy["skin"]!.GetValue<string>() == "default" &&
        mergedLegacy["fontSize"]!.GetValue<int>() == 16 &&
        mergedLegacy["windowHeight"]!.GetValue<double>() == 468 &&
        !mergedLegacy["usageStatistics"]!.GetValue<bool>() &&
        !mergedLegacy.ContainsKey("namesFolder") &&
        mergedLegacy["hotKey"]!["keyCode"]!.GetValue<int>() == 74 &&
        mergedLegacy["shortcuts"]!["search"]!["modifiers"]!.GetValue<int>() == 2 &&
        Preferences.ReadDock(mergedLegacy["dock"]) == Dock.Default,
        "旧版或缺字段设置合并默认值并回退越界项");

    bool priorPin = false;
    var activeSettings = Preferences.Load(baseDefaults, null);
    activeSettings["hotKey"] = System.Text.Json.JsonSerializer.SerializeToNode(new Key(75, 3, "Ctrl+Alt+K"), Disk.Json);
    activeSettings["pinned"] = true; // 模拟进入自由移动后窗口自动置顶
    var staleWebPayload = Preferences.Load(baseDefaults, null);
    staleWebPayload["pinned"] = true;
    staleWebPayload["fontSize"] = 18;
    staleWebPayload["windowWidth"] = 999;
    var (runtimeKeep, persistedKeep) = Preferences.PrepareSave(
        activeSettings, staleWebPayload, Dock.Default, 500, 460, floating: true, ref priorPin, fromWeb: true);
    Check(!priorPin && runtimeKeep["pinned"]!.GetValue<bool>() && !persistedKeep["pinned"]!.GetValue<bool>() &&
        runtimeKeep["hotKey"]!["keyCode"]!.GetValue<int>() == 75 &&
        runtimeKeep["windowWidth"]!.GetValue<double>() == 500,
        "自由移动中仅改字号不覆盖原置顶意图，且保留原生最新快捷键与尺寸");

    priorPin = true;
    var unpinPayload = runtimeKeep.DeepClone().AsObject();
    unpinPayload["pinned"] = false;
    var (runtimeUnpin, persistedUnpin) = Preferences.PrepareSave(
        runtimeKeep, unpinPayload, Dock.Default, 500, 460, floating: true, ref priorPin, fromWeb: true);
    Check(!priorPin && !runtimeUnpin["pinned"]!.GetValue<bool>() && !persistedUnpin["pinned"]!.GetValue<bool>(),
        "自由移动中主动取消置顶同步更新归位与落盘状态");

    var repinPayload = runtimeUnpin.DeepClone().AsObject();
    repinPayload["pinned"] = true;
    var (runtimeRepin, persistedRepin) = Preferences.PrepareSave(
        runtimeUnpin, repinPayload, Dock.Default, 500, 460, floating: true, ref priorPin, fromWeb: true);
    Check(priorPin && runtimeRepin["pinned"]!.GetValue<bool>() && persistedRepin["pinned"]!.GetValue<bool>(),
        "自由移动中主动开启置顶后归位与重启均保留置顶");

    var badSkinPayload = runtimeRepin.DeepClone().AsObject();
    badSkinPayload["skin"] = "unknown";
    Reject(() => Preferences.PrepareSave(runtimeRepin, badSkinPayload, Dock.Default, 480, 468, false, ref priorPin, true),
        "设置接口拒绝无效皮肤枚举");

    Reject(() => Notes.CheckNames(new() { ["page-1"] = "" }), "拒绝空字符串页名以对齐 Mac 备份校验");
    Reject(() => Notes.CheckNames(new() { ["page-1"] = "   " }), "拒绝纯空白页名以对齐 Mac 备份校验");
    string familyEmoji = "\U0001F468\u200D\U0001F469\u200D\U0001F467\u200D\U0001F466";
    string twentyClusters = string.Concat(Enumerable.Repeat(familyEmoji, 20));
    string eightyClusters = string.Concat(Enumerable.Repeat(familyEmoji, 80));
    Notes.CheckNames(new() { ["page-1"] = twentyClusters });
    Check(true, "兼容 Mac 导出的 20 个组合 Emoji 字素簇页名");
    Reject(() => Notes.CheckNames(new() { ["page-1"] = twentyClusters + "多" }), "超过 20 个字素簇的页名仍被拒绝");
    var emojiFiling = new Notes(Path.Combine(root.FullName, "emoji-filing"));
    emojiFiling.Save(note);
    var emojiTurn = emojiFiling.TurnPage("page-1", 2, eightyClusters);
    Check(emojiFiling.FiledPages().Single().Id == emojiTurn.Id, "兼容 80 个组合 Emoji 字素簇的归档标题");
    Reject(() => (new FiledPage(Guid.NewGuid(), eightyClusters + "超", DateTimeOffset.UtcNow, note)).Validate(),
        "超过 80 个字素簇的归档标题仍被拒绝");
    Check(Notes.DisplayName(new JsonObject { ["pageNames"] = new JsonObject { ["page-1"] = "   " } }, "page-1", "日常") == "日常" &&
        Notes.DisplayName(new JsonObject { ["pageNames"] = new JsonObject { ["page-1"] = "工作台" } }, "page-1", "日常") == "工作台",
        "原生浮窗遇到空白页名回退默认名称");

    Check(Preferences.DecideClose(ready: false, exit: true, active: false, fold: false) == CloseDecision.ShutdownNow &&
        Preferences.DecideClose(ready: false, exit: false, active: true, fold: false) == CloseDecision.HideNow &&
        Preferences.DecideClose(ready: false, exit: false, active: false, fold: false) == CloseDecision.Ignore &&
        Preferences.DecideClose(ready: false, exit: false, active: true, fold: true) == CloseDecision.Ignore &&
        Preferences.DecideClose(ready: true, exit: true, active: false, fold: false) == CloseDecision.Flush,
        "编辑器未就绪或加载失败时退出不死锁，主动关闭可收起，被动失焦不闪退");

    var archivePath = Path.Combine(root.FullName, "valid-archive.json");
    Disk.Write(archivePath, store.Export());
    Check(Archive.ReadFile(archivePath).Notes.Length == 7, "正常体积备份通过文件读取校验");
    var hugePath = Path.Combine(root.FullName, "huge-archive.json");
    using (var huge = new FileStream(hugePath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        huge.SetLength(Archive.MaxBytes + 1);
    Reject(() => Archive.ReadFile(hugePath), "拒绝超过 20 MB 的备份文件");
}
finally { root.Delete(true); }
