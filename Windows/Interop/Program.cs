using Jot;

try
{
    Archive incoming;
    try { incoming = Archive.ReadFile(args[1]); }
    catch (Exception error) when (error is InvalidDataException or System.Text.Json.JsonException)
    {
        // 仅对输入内容校验失败返回 2，文件访问、落盘和重开错误仍返回 1。
        Console.Error.WriteLine(error.Message);
        return 2;
    }
    // 仓库用绝对目录区分初始便签和恢复记录，统一处理相对路径及混合分隔符。
    var root = Path.GetFullPath(args[0]);
    var output = Path.GetFullPath(args[2]);
    var store = new Notes(root);
    store.Restore(incoming);
    // 重建仓库，从活动目录重新读取七页和归档。
    Disk.Write(output, new Notes(root).Export());
    return 0;
}
catch (Exception error)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}
