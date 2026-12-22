import Foundation

// 扩展只读取有限摘要，操作由主程序验证版本后交给已有编辑器写入。
struct WidgetSnapshot: Codable {
    static var preview: Bool {
        let id = Bundle.main.bundleIdentifier
        return id == "local.totnotes.preview" || id == "local.totnotes.preview.widget"
    }
    static var scheme: String { preview ? "jot-preview" : "jot-local" }
    static var kind: String { preview ? "JotPagePreview" : "JotPage" }
    let pages: [PageDigest]
    let skin: String
    let token: UUID
    // 旧缓存只有一个令牌。打开链接保持稳定，待办链接按页失效。
    private var taskTokens: [String: UUID]?

    init(pages: [PageDigest], skin: String, token: UUID) {
        self.pages = pages
        self.skin = skin
        self.token = token
    }

    func taskToken(for pageID: String) -> UUID { taskTokens?[pageID] ?? token }

    static func updated(pages: [PageDigest], skin: String, previous: WidgetSnapshot?) -> WidgetSnapshot {
        var result = WidgetSnapshot(pages: pages, skin: skin, token: previous?.token ?? UUID())
        var keys: [String: UUID] = [:]
        for page in pages {
            if let previous, let old = previous.pages.first(where: { $0.id == page.id }),
               old.revision == page.revision, old.hidden == page.hidden, old.tasks == page.tasks {
                keys[page.id] = previous.taskToken(for: page.id)
            } else {
                keys[page.id] = UUID()
            }
        }
        result.taskTokens = keys
        return result
    }

    static var location: URL? {
        guard let group = Bundle.main.object(forInfoDictionaryKey:"JotGroup") as? String else { return nil }
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier:group)?.appendingPathComponent("JotPages.json")
    }
    static func read(from location: URL? = Self.location) -> WidgetSnapshot? {
        guard let location, let data = try? Data(contentsOf:location) else { return nil }
        return try? JSONDecoder().decode(Self.self,from:data)
    }
    func action(_ url: URL) -> (page:PageDigest, task:Int?)? {
        guard url.scheme == Self.scheme, let page = pages.first(where: { $0.id == url.host }),
              url.pathComponents.count == 3 else { return nil }
        let key = url.pathComponents[1]
        if url.lastPathComponent == "open" { return key == token.uuidString ? (page,nil) : nil }
        guard !page.hidden, key == taskToken(for: page.id).uuidString,
              let index = Int(url.lastPathComponent), page.tasks.contains(where:{ $0.index == index }) else { return nil }
        return (page,index)
    }
}

#if !JOT_WIDGET
// macOS 首次访问共享容器可能等待用户确认。读写串行执行，避免阻塞编辑器或用旧摘要覆盖新内容。
actor WidgetSnapshotStore {
    private let location: @Sendable () -> URL?

    init(location: @escaping @Sendable () -> URL? = { WidgetSnapshot.location }) {
        self.location = location
    }

    func action(_ url: URL) -> (page: PageDigest, task: Int?)? {
        WidgetSnapshot.read(from: location())?.action(url)
    }

    func clear() throws {
        guard let url = location(), FileManager.default.fileExists(atPath: url.path) else { return }
        try FileManager.default.removeItem(at: url)
    }

    func update(pages: [PageDigest], skin: String) throws -> Bool {
        try Task.checkCancellation()
        guard let url = location() else { throw CocoaError(.fileWriteNoPermission) }
        let previous = WidgetSnapshot.read(from: url)
        if let previous, previous.pages == pages && previous.skin == skin { return false }
        let snapshot = WidgetSnapshot.updated(pages: pages, skin: skin, previous: previous)
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Task.checkCancellation()
        try JSONEncoder().encode(snapshot).write(to: url, options: .atomic)
        return true
    }
}
#endif
