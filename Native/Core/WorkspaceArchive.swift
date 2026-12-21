import Foundation

struct WorkspaceArchive: Codable {
    var format = "tot-notes-backup"
    var version = 1
    var createdAt: Date
    var pageNames: [String: String]
    var notes: [NoteSnapshot]
    var filedPages: [FiledPage]? = nil
    static func decode(_ data: Data) throws -> WorkspaceArchive {
        do {
            let archive = try NoteSnapshot.decoder().decode(WorkspaceArchive.self, from: data)
            try archive.validate(); return archive
        } catch {
            throw NSError(domain: "TotNotes", code: 3, userInfo: [NSLocalizedDescriptionKey: "这不是有效的Jot 完整备份，或备份版本不受支持。请选择 Jot 导出的 JSON 备份；当前便签没有改动。"])
        }
    }
    func validate() throws {
        let pageIDs = Set(notes.map(\.pageID))
        guard format == "tot-notes-backup", version == 1, notes.count == 7,
              pageIDs == Set((1...7).map { "page-\($0)" }) else { throw NoteError.invalidDocument }
        var settings = AppSettings(); settings.pageNames = pageNames; try settings.validate()
        for note in notes { try note.validate() }
        if let filedPages {
            guard Set(filedPages.map(\.id)).count == filedPages.count else { throw NoteError.invalidDocument }
            for entry in filedPages {
                let name = entry.title.trimmingCharacters(in: .whitespacesAndNewlines)
                guard pageIDs.contains(entry.snapshot.pageID), !name.isEmpty, entry.title.count <= 80 else { throw NoteError.invalidDocument }
                try entry.snapshot.validate()
            }
        }
    }
}
