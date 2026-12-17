import XCTest
@testable import TotNotesCore

final class AppSettingsTests: XCTestCase {
    func testCustomShortcutsPersistAndRejectConflicts() throws {
        var settings = AppSettings()
        settings.shortcuts["search"] = .init(keyCode: 5, modifiers: 768, label: "⇧⌘G")
        try settings.validate()
        let decoded = try JSONDecoder().decode(AppSettings.self, from: JSONEncoder().encode(settings))
        XCTAssertEqual(decoded.shortcuts, settings.shortcuts)
        settings.shortcuts["export"] = settings.shortcuts["search"]
        XCTAssertThrowsError(try settings.validate())
        settings.shortcuts["export"] = AppShortcuts.defaults["export"]
        settings.hotKey = settings.shortcuts["search"]!
        XCTAssertThrowsError(try settings.validate())
        settings.hotKey = .init(keyCode: 5, modifiers: 256, label: "⌘G")
        XCTAssertThrowsError(try settings.validate())
        settings.hotKey = HotKeySettings()
        for key in [HotKeySettings(keyCode: 0, modifiers: 256, label: "⌘A"), .init(keyCode: 11, modifiers: 768, label: "⇧⌘B"), .init(keyCode: 8, modifiers: 2304, label: "⌥⌘C")] {
            settings.shortcuts["search"] = key
            XCTAssertThrowsError(try settings.validate())
        }
        XCTAssertThrowsError(try AppShortcuts.validateGlobal(.init(keyCode: 0, modifiers: 256, label: "⌘A")))
        try AppShortcuts.validateGlobal(HotKeySettings())
        let old = try JSONDecoder().decode(AppSettings.self, from: Data("{}".utf8))
        XCTAssertEqual(old.shortcuts, AppShortcuts.defaults)
    }
    func testSettingsRoundTripAndDefaultKeepLegacyPage() throws {
        var settings = AppSettings()
        XCTAssertEqual(settings.pageID, "page-1")
        settings.pageID = "page-7"; settings.theme = "dark"; settings.fontSize = 18; settings.pinned = true
        let decoded = try JSONDecoder().decode(AppSettings.self, from: JSONEncoder().encode(settings))
        try decoded.validate()
        XCTAssertEqual(decoded, settings)
    }
    func testRejectsInvalidPagesAndPreferences() throws {
        var settings = AppSettings(); settings.pageID = "../notes"
        XCTAssertThrowsError(try settings.validate())
        settings = AppSettings(); settings.fontSize = 200
        XCTAssertThrowsError(try settings.validate())
        settings = AppSettings(); settings.theme = "other"
        XCTAssertThrowsError(try settings.validate())
    }
    func testLegacySettingsKeepPreferencesAndDefaultNewFields() throws {
        let data = Data(#"{"pageID":"page-7","theme":"dark","fontSize":18,"pinned":true,"reduceTransparency":true}"#.utf8)
        let settings = try JSONDecoder().decode(AppSettings.self, from: data)
        XCTAssertEqual(settings.pageID, "page-7"); XCTAssertTrue(settings.pinned)
        XCTAssertEqual(settings.windowWidth, 480); XCTAssertEqual(settings.windowHeight, 478)
        XCTAssertEqual(settings.hotKey, HotKeySettings())
        try settings.validate()
        var invalid = settings; invalid.windowWidth = 100
        XCTAssertThrowsError(try invalid.validate())
        invalid = settings; invalid.hotKey.modifiers = 512
        XCTAssertThrowsError(try invalid.validate())
    }
    func testSkinsAndFontsPersistWithoutChangingLegacyPreferences() throws {
        let old = try JSONDecoder().decode(AppSettings.self, from: Data(#"{"theme":"dark","fontSize":18}"#.utf8))
        XCTAssertEqual(old.skin, "default"); XCTAssertEqual(old.fontFamily, "auto"); XCTAssertTrue(old.decorations)
        for skin in ["default", "grid", "cream", "marker", "mint", "sakura", "manuscript", "sea"] {
            var next = old; next.skin = skin; next.fontFamily = "hand"; next.decorations = false
            try next.validate()
            let loaded = try JSONDecoder().decode(AppSettings.self, from: JSONEncoder().encode(next))
            XCTAssertEqual(loaded, next); XCTAssertEqual(loaded.theme, "dark"); XCTAssertEqual(loaded.fontSize, 18)
        }
        var invalid = old; invalid.skin = "unknown"
        XCTAssertThrowsError(try invalid.validate())
        invalid = old; invalid.fontFamily = "external-font"
        XCTAssertThrowsError(try invalid.validate())
    }
    func testHotKeyConflictRetainsOldRegistration() throws {
        var released: [UInt32] = []
        let binding = HotKeyRegistration<UInt32>(register: { key in
            if key.keyCode == 0 { throw CocoaError(.featureUnsupported) }; return key.keyCode
        }, unregister: { released.append($0) })
        try binding.apply(HotKeySettings())
        var conflict = HotKeySettings(); conflict.keyCode = 0
        XCTAssertThrowsError(try binding.apply(conflict))
        XCTAssertEqual(binding.current, HotKeySettings()); XCTAssertTrue(released.isEmpty)
        var available = HotKeySettings(); available.keyCode = 1
        try binding.apply(available)
        XCTAssertEqual(released, [49]); XCTAssertEqual(binding.current, available)
    }
    func testAllSevenNotesPersistIndependently() async throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let repository = NoteRepository(directory: directory)
        for index in 1...7 {
            let note = NoteSnapshot(schemaVersion: 1, pageID: "page-\(index)", revision: 1, updatedAt: Date(),
                document: .object(["type": .string("doc"), "content": .array([.object(["type": .string("paragraph"), "content": .array([.object(["type": .string("text"), "text": .string("第\(index)页")])])])])]), selection: EditorSelection(anchor: 1, head: 1))
            _ = try await repository.save(note)
        }
        let fresh = NoteRepository(directory: directory)
        for index in 1...7 {
            let loaded = try await fresh.load(pageID: "page-\(index)")
            XCTAssertEqual(loaded?.snapshot.pageID, "page-\(index)")
            XCTAssertEqual(loaded?.snapshot.document["content"], .array([.object(["type": .string("paragraph"), "content": .array([.object(["type": .string("text"), "text": .string("第\(index)页")])])])]))
        }
    }
}

extension AppSettingsTests {
    func testPaperAndPreviewPreferencesMigrate() throws {
        let legacy = Data("""
        {"hoverPreview":false,"hoverDelay":500,"hidePreviewText":true,"foldPreview":false,
         "widgetEnabled":false,"widgetPrivate":true,"guideSeen":true,"skin":"ink"}
        """.utf8)
        var settings = try JSONDecoder().decode(AppSettings.self, from: legacy)
        XCTAssertEqual(settings.skin, "ink")
        XCTAssertTrue(settings.guideSeen)
        XCTAssertTrue(settings.widgetEnabled)
        XCTAssertFalse(settings.widgetPrivate)
        XCTAssertTrue(settings.foldPreview)
        XCTAssertTrue(settings.hoverPreview)
        XCTAssertFalse(settings.hidePreviewText)
        XCTAssertEqual(settings.hoverDelay, 240)
        for id in ["moon", "ink", "citrus"] {
            settings.skin = id
            try settings.validate()
        }
        let reloaded = try JSONDecoder().decode(AppSettings.self, from: JSONEncoder().encode(settings))
        XCTAssertEqual(reloaded, settings)
    }
}
