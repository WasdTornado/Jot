import AppKit

// 并排运行的本地体验包固定使用独立仓库，双击启动也不会触碰正式便签。
if WidgetSnapshot.preview {
    let root = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/TotNotesQA/jot-preview/notes")
    setenv("TOT_NOTES_DATA_DIR",root.path,1)
}

// AppKit 的主事件循环在进程主线程运行。
MainActor.assumeIsolated {
    let application = NSApplication.shared
    let delegate = AppDelegate()
    application.delegate = delegate
    application.setActivationPolicy(WidgetSnapshot.preview ? .regular : .accessory)
    withExtendedLifetime(delegate) { application.run() }
}
