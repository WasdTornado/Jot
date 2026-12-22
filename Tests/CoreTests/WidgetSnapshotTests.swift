import XCTest
@testable import TotNotesCore

final class WidgetSnapshotTests: XCTestCase {
    @MainActor
    func testWidgetStoreKeepsContainerAccessOffMainThread() async throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let file = directory.appendingPathComponent("JotPages.json")
        let store = WidgetSnapshotStore {
            XCTAssertFalse(Thread.isMainThread)
            return file
        }
        let page = PageDigest(id:"page-1", name:"验收")
        let first = try await store.update(pages:[page], skin:"sea")
        let repeated = try await store.update(pages:[page], skin:"sea")
        XCTAssertTrue(first)
        XCTAssertFalse(repeated)
        let saved = try JSONDecoder().decode(WidgetSnapshot.self, from:Data(contentsOf:file))
        let link = try XCTUnwrap(URL(string:"jot-local://page-1/" + saved.token.uuidString + "/open"))
        let action = await store.action(link)
        XCTAssertEqual(action?.page, page)
        try await store.clear()
        XCTAssertFalse(FileManager.default.fileExists(atPath:file.path))
    }

    func testRefreshingAnotherPagePreservesLinksButRejectsChangedTasks() throws {
        var first = PageDigest(id:"page-1", name:"日常", tasks:[.init(index:0, text:"买花", done:false)])
        var second = PageDigest(id:"page-2", name:"灵感")
        let old = WidgetSnapshot(pages:[first, second], skin:"ink", token:UUID())
        let prefix = "jot-local://page-1/" + old.token.uuidString
        let open = try XCTUnwrap(URL(string:prefix + "/open"))
        let toggle = try XCTUnwrap(URL(string:prefix + "/0"))
        second.revision += 1
        let refreshed = WidgetSnapshot.updated(pages:[first, second], skin:"sea", previous:old)
        let saved = try JSONDecoder().decode(WidgetSnapshot.self, from:JSONEncoder().encode(refreshed))
        XCTAssertEqual(saved.action(open)?.page.id, first.id)
        XCTAssertEqual(saved.action(toggle)?.task, 0)
        first.revision += 1
        first.tasks = [.init(index:0, text:"取快递", done:false)]
        let changed = WidgetSnapshot.updated(pages:[first, second], skin:"sea", previous:saved)
        XCTAssertEqual(changed.action(open)?.page.id, first.id)
        XCTAssertNil(changed.action(toggle))
        let fresh = try XCTUnwrap(URL(string:"jot-local://page-1/" + changed.taskToken(for:first.id).uuidString + "/0"))
        XCTAssertEqual(changed.action(fresh)?.task, 0)
        first.hidden = true
        let redacted = WidgetSnapshot.updated(pages:[first], skin:"sea", previous:changed)
        XCTAssertNil(redacted.action(fresh))
        first.hidden = false
        XCTAssertNil(WidgetSnapshot.updated(pages:[first], skin:"sea", previous:redacted).action(fresh))
    }

    func testWidgetUsesFreshLinkForVisibleTaskOnly() throws {
        let id = UUID()
        var page = PageDigest(id:"page-1",name:"日常",tasks:[.init(index:2,text:"买花",done:false)])
        let snapshot = WidgetSnapshot(pages:[page],skin:"ink",token:id)
        let prefix = "jot-local://page-1/" + id.uuidString
        XCTAssertEqual(snapshot.action(URL(string:prefix + "/2")!)?.task,2)
        XCTAssertNil(snapshot.action(URL(string:prefix + "/3")!))
        XCTAssertNil(snapshot.action(URL(string:"jot-local://page-1/" + UUID().uuidString + "/2")!))
        page.hidden = true
        let hidden = WidgetSnapshot(pages:[page],skin:"ink",token:id)
        XCTAssertNil(hidden.action(URL(string:prefix + "/2")!))
        XCTAssertEqual(hidden.action(URL(string:prefix + "/open")!)?.page.id,"page-1")
    }
}
