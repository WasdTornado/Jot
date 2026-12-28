import XCTest
@testable import TotNotesCore

final class NoteRepositoryTests: XCTestCase {
    func temporaryDirectory() throws -> URL {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        addTeardownBlock { try? FileManager.default.removeItem(at: url) }
        return url
    }

    func note(_ revision: Int64 = 1, text: String = "今天整理会议记录") throws -> NoteSnapshot {
        let data = Data("""
        {"type":"doc","content":[{"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":true},"content":[{"type":"paragraph","content":[{"type":"text","text":"\(text)"}]}]}]}]}
        """.utf8)
        return NoteSnapshot(schemaVersion: 1, pageID: "page-1", revision: revision,
                            updatedAt: Date(timeIntervalSince1970: 1000),
                            document: try JSONDecoder().decode(JSONValue.self, from: data),
                            selection: EditorSelection(anchor: 2, head: 2))
    }

    func testReloadPreservesChineseAndTaskState() async throws {
        let dir = try temporaryDirectory()
        let original = try note()
        let repo = NoteRepository(directory: dir)
        _ = try await repo.save(original)
        let restored = try await NoteRepository(directory: dir).load(pageID: "page-1")
        XCTAssertEqual(restored?.snapshot, original)
        XCTAssertEqual(restored?.recovered, false)
    }

    func testManualRestorePreservesCurrentVersionEvenWithinBackupThrottle() async throws {
        let repo = NoteRepository(directory: try temporaryDirectory(), now: { Date(timeIntervalSince1970: 2000) })
        _ = try await repo.save(note(1, text: "旧正文")); _ = try await repo.save(note(2, text: "当前正文"))
        let history = try await repo.history(pageID: "page-1")
        let selected = try XCTUnwrap(history.first)
        let restored = try await repo.restore(pageID: "page-1", backupID: selected.id, expectedRevision: 2)
        XCTAssertEqual(restored.revision, 3)
        XCTAssertEqual(restored.document, try note(1, text: "旧正文").document)
        let updatedHistory = try await repo.history(pageID: "page-1")
        XCTAssertTrue(updatedHistory.contains { $0.snapshot.document == (try? note(2, text: "当前正文").document) })
        do { _ = try await repo.restore(pageID: "page-1", backupID: selected.id, expectedRevision: 2); XCTFail("旧修订号不能覆盖恢复后的正文") } catch { }
        do { _ = try await repo.restore(pageID: "page-1", backupID: "../page-1.json", expectedRevision: 3); XCTFail("不能越过备份目录") } catch { }
    }

    func testFailedRestoreRetainsCurrentFileAndItsBackup() async throws {
        let directory = try temporaryDirectory()
        let original = NoteRepository(directory: directory)
        _ = try await original.save(note(1, text: "历史")); _ = try await original.save(note(2, text: "当前"))
        var files = DocumentFiles()
        files.atomicWrite = { data, url in
            if url.lastPathComponent == "page-1.json" { throw CocoaError(.fileWriteNoPermission) }
            try data.write(to: url, options: .atomic)
        }
        let repository = NoteRepository(directory: directory, files: files)
        let history = try await repository.history(pageID: "page-1")
        do { _ = try await repository.restore(pageID: "page-1", backupID: XCTUnwrap(history.first).id, expectedRevision: 2); XCTFail("应报告写入失败") } catch { }
        let current = try await NoteRepository(directory: directory).load(pageID: "page-1")
        XCTAssertEqual(current?.snapshot.document, try note(2, text: "当前").document)
        let backups = try await repository.history(pageID: "page-1")
        XCTAssertTrue(backups.contains { $0.snapshot.document == current?.snapshot.document })
    }
    func testSaveRetryRequiresMatchingDocumentAndSelection() async throws {
        let repo = NoteRepository(directory: try temporaryDirectory())
        var retry = try note(3)
        _ = try await repo.save(retry)
        retry.updatedAt = Date()
        let same = try await repo.save(retry)
        XCTAssertFalse(same.ignored)
        retry.selection.head += 1
        let moved = try await repo.save(retry)
        XCTAssertTrue(moved.ignored)
        let conflict = try await repo.save(note(3, text: "另一个版本"))
        XCTAssertTrue(conflict.ignored)
    }

    func testStaleRevisionCannotOverwrite() async throws {
        let repo = NoteRepository(directory: try temporaryDirectory())
        _ = try await repo.save(note(4))
        let receipt = try await repo.save(note(2, text: "旧正文"))
        XCTAssertTrue(receipt.ignored)
        XCTAssertEqual(receipt.revision, 4)
        let loaded = try await repo.load(pageID: "page-1")
        XCTAssertEqual(loaded?.snapshot.revision, 4)
    }

    func testEmptyNoteIsValid() async throws {
        let repo = NoteRepository(directory: try temporaryDirectory())
        var empty = try note()
        empty.document = .object(["type": .string("doc"), "content": .array([.object(["type": .string("paragraph")])])])
        _ = try await repo.save(empty)
        let loaded = try await repo.load(pageID: "page-1")
        XCTAssertEqual(loaded?.snapshot.document, empty.document)
    }

    func testWriteFailureLeavesPriorDocumentIntact() async throws {
        let dir = try temporaryDirectory()
        _ = try await NoteRepository(directory: dir).save(note())
        var files = DocumentFiles()
        files.atomicWrite = { _, _ in throw CocoaError(.fileWriteNoPermission) }
        do { _ = try await NoteRepository(directory: dir, files: files).save(note(2)); XCTFail("应报告写入失败") }
        catch { }
        let loaded = try await NoteRepository(directory: dir).load(pageID: "page-1")
        XCTAssertEqual(loaded?.snapshot.revision, 1)
    }

    func testCorruptPrimaryPreservesFileAndRecoversBackup() async throws {
        let dir = try temporaryDirectory()
        let repo = NoteRepository(directory: dir)
        _ = try await repo.save(note(1))
        _ = try await repo.save(note(2, text: "已更新正文"))
        let damaged = Data("{broken".utf8)
        try damaged.write(to: dir.appendingPathComponent("page-1.json"))
        let recovered = try await NoteRepository(directory: dir).load(pageID: "page-1")
        XCTAssertEqual(recovered?.snapshot.revision, 1)
        XCTAssertEqual(recovered?.recovered, true)
        let preserved = try FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)
            .filter { $0.lastPathComponent.hasPrefix("corrupt-") }
        XCTAssertEqual(preserved.count, 1)
        XCTAssertEqual(try Data(contentsOf: XCTUnwrap(preserved.first)), damaged)
    }

    func testCorruptPrimaryWithoutBackupDoesNotInitializeBlank() async throws {
        let dir = try temporaryDirectory()
        let url = dir.appendingPathComponent("page-1.json")
        try Data("broken".utf8).write(to: url)
        do { _ = try await NoteRepository(directory: dir).load(pageID: "page-1"); XCTFail("应报告损坏") }
        catch { }
        XCTAssertEqual(try String(contentsOf: url), "broken")
    }

    func testSnapshotsRespect60SecondsAndLimit10() async throws {
        let dir = try temporaryDirectory()
        var time = Date(timeIntervalSince1970: 2000)
        let repo = NoteRepository(directory: dir, now: { time })
        _ = try await repo.save(note(1))
        _ = try await repo.save(note(2, text: "已更新正文"))
        _ = try await repo.save(note(3))
        let backups = dir.appendingPathComponent("backups/page-1")
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: backups.path).count, 1)
        for rev in 4...16 {
            time = time.addingTimeInterval(61)
            _ = try await repo.save(note(Int64(rev), text: "正文版本\(rev)"))
        }
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: backups.path).count, 10)
    }

    func testSelectionOnlyChangesDoNotConsumeHistory() async throws {
        let dir = try temporaryDirectory()
        var time = Date(timeIntervalSince1970: 2000)
        let repo = NoteRepository(directory: dir, now: { time })
        _ = try await repo.save(note(1, text: "旧正文"))
        _ = try await repo.save(note(2, text: "当前正文"))
        for revision in 3...15 {
            time = time.addingTimeInterval(61)
            var next = try note(Int64(revision), text: "当前正文")
            next.selection = EditorSelection(anchor: revision, head: revision)
            _ = try await repo.save(next)
        }
        let backups = dir.appendingPathComponent("backups/page-1")
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: backups.path).count, 1)
        let loaded = try await repo.load(pageID: "page-1")
        XCTAssertEqual(loaded?.snapshot.selection.anchor, 15)
        _ = try await repo.save(note(16, text: "新正文"))
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: backups.path).count, 2)
    }

    func testInvalidInternalNodesRecoverValidBackup() async throws {
        let invalidDocuments = [
            "{\"type\":\"doc\",\"content\":[{\"type\":\"unknownBrokenNode\"}]}",
            "{\"type\":\"doc\",\"content\":[{\"type\":\"taskList\",\"content\":[{\"type\":\"paragraph\"}]}]}",
            "{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\"}]}]}",
            "{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"正文\",\"marks\":[{\"type\":\"unknownMark\"}]}]}]}"
        ]
        for source in invalidDocuments {
            let dir = try temporaryDirectory()
            let repo = NoteRepository(directory: dir)
            _ = try await repo.save(note(1)); _ = try await repo.save(note(2, text: "已更新正文"))
            var damaged = try note(3)
            damaged.document = try JSONDecoder().decode(JSONValue.self, from: Data(source.utf8))
            let data = try NoteSnapshot.encoder().encode(damaged)
            try data.write(to: dir.appendingPathComponent("page-1.json"))
            let loaded = try await NoteRepository(directory: dir).load(pageID: "page-1")
            XCTAssertEqual(loaded?.recovered, true)
            XCTAssertEqual(loaded?.snapshot.revision, 1)
            XCTAssertEqual(try Data(contentsOf: dir.appendingPathComponent("page-1.json")), data)
        }
    }

    func testRejectsUnsafePageAndUnsupportedSchema() async throws {
        let repo = NoteRepository(directory: try temporaryDirectory())
        for invalid in ["../outside", ""] {
            var n = try note(); n.pageID = invalid
            do { _ = try await repo.save(n); XCTFail("应拒绝非法页 ID") } catch { }
        }
        var n = try note(); n.schemaVersion = 2
        do { _ = try await repo.save(n); XCTFail("应拒绝未来格式") } catch { }
    }
    func testUnsupportedFormatNeverFallsBackToOlderBackup() async throws {
        let dir = try temporaryDirectory()
        let repo = NoteRepository(directory: dir)
        _ = try await repo.save(note(1)); _ = try await repo.save(note(2, text: "已更新正文"))
        var future = try note(5); future.schemaVersion = 2
        let data = try NoteSnapshot.encoder().encode(future)
        try data.write(to: dir.appendingPathComponent("page-1.json"))
        do { _ = try await NoteRepository(directory: dir).load(pageID: "page-1"); XCTFail("未来格式不可用旧备份替换") }
        catch { }
        XCTAssertEqual(try Data(contentsOf: dir.appendingPathComponent("page-1.json")), data)
    }
}

extension NoteRepositoryTests {
    func testPageArchiveSurvivesRestartAndProtectsReplacement() async throws {
        let dir = try temporaryDirectory()
        let repo = NoteRepository(directory: dir)
        let first = try note()
        _ = try await repo.save(first)
        try await repo.savePageNames(["page-1":"周末"])
        let change = try await repo.turnPage(pageID: "page-1", expectedRevision: 1, title: "第一张")
        XCTAssertEqual(change.snapshot.revision, 2)
        XCTAssertTrue(change.snapshot.isEmptyPage)
        let next = NoteRepository(directory: dir)
        let entries = try await next.filedPages()
        XCTAssertEqual(entries.first?.snapshot, first)
        let second = try note(3, text: "新写的清单")
        _ = try await next.save(second)
        let restored = try await next.restoreFiledPage(id: change.id, pageID: "page-1", expectedRevision: 3, undo: false)
        XCTAssertEqual(restored.document, first.document)
        XCTAssertEqual(restored.revision, 4)
        let items = try await next.filedPages()
        XCTAssertTrue(items.contains { $0.snapshot == second })
        let names = try await next.storedPageNames()
        XCTAssertEqual(names?["page-1"], "周末")
    }
}

extension NoteRepositoryTests {
    func testPageArchiveFailurePreservesSourceAndRejectsStaleRevision() async throws {
        let dir = try temporaryDirectory()
        let original = try note()
        _ = try await NoteRepository(directory: dir).save(original)
        var files = DocumentFiles()
        files.atomicWrite = { data,url in
            if url.lastPathComponent == "page-1.json" { throw CocoaError(.fileWriteOutOfSpace) }
            try data.write(to: url)
        }
        let repo = NoteRepository(directory: dir, files: files)
        do { _ = try await repo.turnPage(pageID: "page-1", expectedRevision: 0, title: "旧"); XCTFail() }
        catch NoteError.invalidDocument {}
        do { _ = try await repo.turnPage(pageID: "page-1", expectedRevision: 1, title: "新"); XCTFail() }
        catch let error as CocoaError { XCTAssertEqual(error.code, .fileWriteOutOfSpace) }
        let disk = try await NoteRepository(directory: dir).load(pageID: "page-1")
        let entries = try await repo.filedPages()
        XCTAssertEqual(disk?.snapshot, original)
        XCTAssertTrue(entries.isEmpty)
    }
}

extension NoteRepositoryTests {
    func testDigestSeparatesSoftBreaksWithoutCreatingExtraTasks() async throws {
        let repo = NoteRepository(directory: try temporaryDirectory())
        var record = try note()
        let data = Data("""
        {"type":"doc","content":[
          {"type":"paragraph","attrs":{"indent":1},"content":[{"type":"text","text":"周末"},{"type":"hardBreak"},{"type":"text","text":"出发"}]},
          {"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":false},"content":[
            {"type":"paragraph","content":[{"type":"text","text":"带相机"},{"type":"hardBreak"},{"type":"text","text":"充好电"}]}
          ]}]}
        ]}
        """.utf8)
        record.document = try JSONDecoder().decode(JSONValue.self, from: data)
        _ = try await repo.save(record)
        let pages = await repo.digests(names: [:], redact: false)
        XCTAssertEqual(pages[2].lines, ["周末", "出发"])
        XCTAssertEqual(pages[2].tasks.map(\.text), ["带相机 充好电"])
        XCTAssertEqual(pages[2].remaining, 1)
    }

    func testDigestRespectsDisplayOrderAndRedactsContent() async throws {
        let repo = NoteRepository(directory: try temporaryDirectory())
        _ = try await repo.save(note())
        let view = await repo.digests(names:["page-1":"行程"], redact:false)
        XCTAssertEqual(view.map(\.id), ["page-2","page-3","page-1","page-4","page-5","page-6","page-7"])
        XCTAssertEqual(view[2].name, "行程")
        XCTAssertEqual(view[2].tasks.first?.text, "今天整理会议记录")
        XCTAssertEqual(view[2].remaining, 0)
        let hidden = await repo.digests(names:[:], redact:true)
        XCTAssertTrue(hidden[2].tasks.isEmpty)
        XCTAssertTrue(hidden[2].lines.isEmpty)
        XCTAssertFalse(String(decoding:try JSONEncoder().encode(hidden),as:UTF8.self).contains("会议"))
    }

    func testFiledPagesSkipDamagedEntryAndSupportDelete() async throws {
        let dir = try temporaryDirectory()
        let repo = NoteRepository(directory: dir)
        _ = try await repo.save(note(1, text: "保留归档"))
        let turn = try await repo.turnPage(pageID: "page-1", expectedRevision: 1, title: "有效归档")
        let damagedURL = dir.appendingPathComponent("filed-pages/\(UUID().uuidString).json")
        try Data("{坏掉的json".utf8).write(to: damagedURL)
        let list = try await repo.filedPages()
        XCTAssertEqual(list.map(\.id), [turn.id])
        try await repo.deleteFiledPage(id: turn.id)
        let afterDelete = try await repo.filedPages()
        XCTAssertTrue(afterDelete.isEmpty)
        do { try await repo.deleteFiledPage(id: turn.id); XCTFail("不存在的归档应抛错") }
        catch NoteError.invalidDocument {}
    }
}
