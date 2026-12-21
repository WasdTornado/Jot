using Jot;

try
{
    var incoming = Archive.ReadFile(args[1]);
    var store = new Notes(args[0]);
    store.Restore(incoming);
    // 重建仓库，从活动目录重新读取七页和归档。
    Disk.Write(args[2], new Notes(args[0]).Export());
    return 0;
}
catch (Exception error)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}
