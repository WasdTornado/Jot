import Foundation

@main
struct ArchiveCheck {
    static func main() async {
        do {
            let args = CommandLine.arguments
            let dir = URL(fileURLWithPath: args[1], isDirectory: true)
            let incoming = try WorkspaceArchive.decode(Data(contentsOf: URL(fileURLWithPath: args[2])))
            let store = NoteRepository(directory: dir)
            let current = try await store.storedPageNames() ?? [:]
            _ = try await store.importArchive(incoming, currentNames: current)
            // 重建仓库，核对磁盘内容而非内存缓存。
            let reopened = NoteRepository(directory: dir)
            let names = try await reopened.storedPageNames() ?? [:]
            let result = try await reopened.archive(pageNames: names)
            try NoteSnapshot.encoder().encode(result).write(to: URL(fileURLWithPath: args[3]))
        } catch {
            print(error.localizedDescription)
            exit(1)
        }
    }
}
