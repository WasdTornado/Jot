import Foundation

struct PageDigest: Codable, Equatable, Identifiable {
    static let ids = ["page-2", "page-3", "page-1", "page-4", "page-5", "page-6", "page-7"]
    static let names = ["灵感", "工作", "日常", "阅读", "草稿", "随想", "生活"]
    static let colors = [0xb58d29, 0xbd7647, 0xb74760, 0x9a78ac, 0x87838c, 0x438b98, 0x758d5d]
    struct Item: Codable, Equatable {
        let index: Int
        let text: String
        let done: Bool
    }
    let id: String
    let name: String
    var revision: Int64 = 0
    var lines: [String] = []
    var tasks: [Item] = []
    var remaining = 0
    var hidden = false
    var title: String { hidden ? "内容已隐藏" : lines.first ?? (tasks.isEmpty ? "空白便签" : "待办清单") }
}

#if !JOT_WIDGET
extension NoteRepository {
    func digests(names: [String:String], redact: Bool) -> [PageDigest] {
        PageDigest.ids.enumerated().map { index, id in
            var result = PageDigest(id: id, name: names[id] ?? PageDigest.names[index], hidden: redact)
            do {
                if let note = try load(pageID: id)?.snapshot {
                    result.revision = note.revision
                    result.read(note.document)
                }
            } catch { if !redact { result.lines = ["暂时无法读取"] } }
            return result
        }
    }
}

private extension PageDigest {
    mutating func read(_ document: JSONValue) {
        func text(_ node: JSONValue) -> String {
            if case .string(let value) = node["text"] { return value }
            if node["type"] == .string("hardBreak") { return "\n" }
            if case .array(let children) = node["content"] { return children.map(text).joined() }
            return ""
        }
        var index = 0
        func visit(_ node: JSONValue, inTask: Bool = false) {
            guard case .string(let type) = node["type"] else { return }
            let isTask = type == "taskItem"
            if isTask {
                let checked = node["attrs"]?["checked"] == .bool(true)
                if !checked { remaining += 1 }
                if !hidden, case .array(let content) = node["content"], let first = content.first {
                    let label = String(text(first).split(whereSeparator: \.isNewline).joined(separator: " ").prefix(96))
                    let item = Item(index:index, text:label.isEmpty ? "未命名待办" : label, done:checked)
                    if tasks.count < 8 { tasks.append(item) }
                    else if !checked, let i = tasks.lastIndex(where: \.done) { tasks.remove(at:i); tasks.append(item) }
                }
                index += 1
            }
            if ["paragraph","heading","codeBlock"].contains(type) {
                if !inTask, !hidden, lines.count < 3 {
                    for row in text(node).split(whereSeparator: \.isNewline) {
                        let line = row.trimmingCharacters(in: .whitespaces)
                        if !line.isEmpty { lines.append(String(line.prefix(100))) }
                        if lines.count == 3 { break }
                    }
                }
                return
            }
            if case .array(let children) = node["content"] {
                for child in children { visit(child, inTask:inTask || isTask) }
            }
        }
        visit(document)
    }
}
#endif
