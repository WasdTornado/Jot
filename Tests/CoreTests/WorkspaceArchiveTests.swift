import XCTest
@testable import TotNotesCore
final class WorkspaceArchiveTests: XCTestCase {
    func testArchiveRestoresAllPagesAndNamesWithNewRevisionsAndRecoveryCopy() async throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let repo = NoteRepository(directory: directory)
        var archive = try await repo.archive(pageNames: ["page-1": "工作项目"])
        archive.notes[0].document = .object(["type": .string("doc"), "content": .array([.object(["type": .string("paragraph"), "content": .array([.object(["type": .string("text"), "text": .string("导入内容")])])])])])
        let restored = try await repo.importArchive(archive, currentNames: [:])
        XCTAssertEqual(restored.notes.count, 7); XCTAssertEqual(restored.notes[0].revision, 1)
        let fresh = NoteRepository(directory: directory)
        let current = try await fresh.archive(pageNames: restored.pageNames)
        XCTAssertEqual(current.notes[0].document, archive.notes[0].document)
        XCTAssertEqual(current.pageNames["page-1"], "工作项目")
        let storedNames = try await fresh.storedPageNames()
        XCTAssertEqual(storedNames, current.pageNames)
        let recovery = try await fresh.latestRecoveryArchive()
        XCTAssertNotEqual(recovery.notes[0].document, current.notes[0].document)
        _ = try await fresh.importArchive(recovery, currentNames: current.pageNames)
        let old = try await fresh.load(pageID: "page-1")
        XCTAssertEqual(old?.snapshot.revision, 2); XCTAssertEqual(old?.snapshot.document, recovery.notes[0].document)
    }
    func testInvalidArchiveAndStagingFailureLeaveAllCurrentPagesUntouched() async throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let original = NoteRepository(directory: directory)
        let archive = try await original.archive(pageNames: [:])
        for var note in archive.notes { note.revision = 3; _ = try await original.save(note) }
        var invalid = archive; invalid.notes.removeLast()
        do { _ = try await original.importArchive(invalid, currentNames: [:]); XCTFail("不完整备份必须拒绝") } catch { }
        var files = DocumentFiles()
        files.atomicWrite = { data, url in
            if url.path.contains(".import-") && url.lastPathComponent == "page-4.json" { throw CocoaError(.fileWriteNoPermission) }
            try data.write(to: url, options: .atomic)
        }
        let failing = NoteRepository(directory: directory, files: files)
        do { _ = try await failing.importArchive(archive, currentNames: [:]); XCTFail("准备失败不得替换目录") } catch { }
        let current = try await NoteRepository(directory: directory).archive(pageNames: [:])
        XCTAssertEqual(current.notes.map(\.revision), [3, 3, 3, 3, 3, 3, 3])
    }
    func testSwapFailureKeepsDiskAndNamesAndCleansStagingDirectory() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let directory = root.appendingPathComponent("notes")
        defer { try? FileManager.default.removeItem(at: root) }
        let repo = NoteRepository(directory: directory)
        try await repo.savePageNames(["page-1": "原页名"])
        var archive = try await repo.archive(pageNames: [:])
        for var note in archive.notes { note.revision = 8; _ = try await repo.save(note) }
        archive.pageNames = ["page-1": "新页名"]
        var files = DocumentFiles(); files.swapDirectories = { _, _ in throw CocoaError(.fileWriteNoPermission) }
        do { _ = try await NoteRepository(directory: directory, files: files).importArchive(archive, currentNames: ["page-1": "原页名"]); XCTFail("交换失败应抛错") } catch { }
        let fresh = NoteRepository(directory: directory)
        let saved = try await fresh.load(pageID: "page-1")
        let names = try await fresh.storedPageNames()
        XCTAssertEqual(saved?.snapshot.revision, 8); XCTAssertEqual(names?["page-1"], "原页名")
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: root.path), ["notes"])
    }

    func testInvalidBackupExplainsRecoveryWithoutChangingData() {
        XCTAssertThrowsError(try WorkspaceArchive.decode(Data("{\"format\":\"invalid\"}".utf8))) { error in
            XCTAssertTrue(error.localizedDescription.contains("当前便签没有改动"))
        }
    }

    func testArchiveIncludesAndAtomicallyRestoresFiledPagesWhileKeepingLegacyCompat() async throws {
        let sourceDir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let targetDir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer {
            try? FileManager.default.removeItem(at: sourceDir)
            try? FileManager.default.removeItem(at: targetDir)
        }
        let source = NoteRepository(directory: sourceDir)
        let note = NoteSnapshot(schemaVersion: 1, pageID: "page-1", revision: 1, updatedAt: Date(),
            document: .object(["type": .string("doc"), "content": .array([.object(["type": .string("paragraph"), "content": .array([.object(["type": .string("text"), "text": .string("第一张归档")])])])])]),
            selection: EditorSelection(anchor: 1, head: 1))
        _ = try await source.save(note)
        let turn = try await source.turnPage(pageID: "page-1", expectedRevision: 1, title: "九月复盘")
        let exported = try await source.archive(pageNames: ["page-1": "日常"])
        XCTAssertEqual(exported.filedPages?.map(\.id), [turn.id])

        let target = NoteRepository(directory: targetDir)
        _ = try await target.importArchive(exported, currentNames: [:])
        let restoredFiled = try await target.filedPages()
        XCTAssertEqual(restoredFiled.map(\.id), [turn.id])
        XCTAssertEqual(restoredFiled.first?.title, "九月复盘")

        // 旧版不含 filedPages 字段的备份不会清空现有归档。
        var legacy = exported
        legacy.filedPages = nil
        _ = try await target.importArchive(legacy, currentNames: ["page-1": "日常"])
        let legacyFiled = try await target.filedPages()
        XCTAssertEqual(legacyFiled.map(\.id), [turn.id])
    }

}

extension WorkspaceArchiveTests {
    func testUnreadableFiledPagePreventsIncompleteBackupAndReplacement() async throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let repo = NoteRepository(directory: directory)
        let empty = try await repo.archive(pageNames: [:])
        var current = empty
        let entry = FiledPage(id: UUID(), title: "正常归档", date: Date(), snapshot: current.notes[0])
        current.filedPages = [entry]
        _ = try await repo.importArchive(current, currentNames: [:])
        let damaged = directory.appendingPathComponent("filed-pages/\(UUID().uuidString).json")
        let bytes = Data("无法解析的归档".utf8)
        try bytes.write(to: damaged)
        let visible = try await repo.filedPages()
        XCTAssertEqual(visible.map(\.id), [entry.id])
        do { _ = try await repo.archive(pageNames: [:]); XCTFail("不能静默漏掉归档") } catch { }
        do { _ = try await repo.importArchive(empty, currentNames: [:]); XCTFail("备份不完整时不能覆盖原目录") } catch { }
        XCTAssertEqual(try Data(contentsOf: damaged), bytes)
        let after = try await repo.load(pageID: "page-1")
        XCTAssertEqual(after?.snapshot.revision, 1)
    }

    func testBackupRejectsFiledPageOutsideSevenPages() async throws {
        let repo = NoteRepository(directory: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString))
        var archive = try await repo.archive(pageNames: [:])
        var invalid = archive.notes[0]
        invalid.pageID = "page-8"
        archive.filedPages = [FiledPage(id: UUID(), title: "没有原页", date: Date(), snapshot: invalid)]
        XCTAssertThrowsError(try archive.validate())
    }
}
