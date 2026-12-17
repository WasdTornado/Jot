import AppKit
import Carbon

@MainActor final class AppDelegate: NSObject, NSApplicationDelegate {
    private var controller: WindowController!
    private let quickPanels = QuickPanels()
    private var statusItem: NSStatusItem!
    private let hotKeyBinding = HotKeyRegistration<EventHotKeyRef>(register: { key in
        var reference: EventHotKeyRef?
        // 使用独占注册检测其他应用占用，避免非独占注册静默失效。
        let result = RegisterEventHotKey(key.keyCode, key.modifiers, EventHotKeyID(signature: 0x544E4F54, id: 1), GetApplicationEventTarget(), UInt32(kEventHotKeyExclusive), &reference)
        guard result == noErr, let reference else {
            throw NSError(domain: "TotNotes.HotKey", code: Int(result), userInfo: [NSLocalizedDescriptionKey: "此快捷键已被占用或不可用，原快捷键保持不变。"])
        }
        return reference
    }, unregister: { UnregisterEventHotKey($0) })
    private let appendBinding = HotKeyRegistration<EventHotKeyRef>(register: { key in
        var reference: EventHotKeyRef?
        let result = RegisterEventHotKey(key.keyCode, key.modifiers, EventHotKeyID(signature: 0x544E4F54, id: 2), GetApplicationEventTarget(), UInt32(kEventHotKeyExclusive), &reference)
        guard result == noErr, let reference else { throw CocoaError(.featureUnsupported) }
        return reference
    }, unregister: { UnregisterEventHotKey($0) })
    private var shortcutMenuItems: [String: NSMenuItem] = [:]
    private var pageMenuItems: [NSMenuItem] = []
    private var eventHandler: EventHandlerRef?
    private var updater: AppUpdater!
    private var pendingLink: URL?
    func application(_ application:NSApplication, open urls:[URL]) {
        guard let url = urls.first, url.scheme == WidgetSnapshot.scheme else { return }
        guard controller != nil else { pendingLink = url; return }
        controller.bridge.widgetLink(url)
    }
    private var terminationPending = false
    private var terminationApproved = false
    func applicationDidFinishLaunching(_ notification: Notification) {
        controller = WindowController()
        controller.bridge.onWidgetOpen = { [weak self] in self?.showNote() }
        updater = AppUpdater(prepare: { [weak self] in
            guard let self else { return false }
            return await self.controller.prepareToHide()
        })
        controller.bridge.onCheckForUpdates = { [weak self] in self?.updater.checkForUpdates(nil) }
        buildMenu()
        controller.bridge.onShortcuts = { [weak self] keys in self?.applyShortcuts(keys) }
        applyShortcuts(controller.bridge.settings.shortcuts)
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let button = statusItem.button {
            quickPanels.bind(button,to:controller)
            quickPanels.open = { [weak self] index in
                self?.showNote()
                self?.controller.selectPage(index)
            }
            quickPanels.toggleTask = { [weak self] page, taskIndex in
                self?.controller.bridge.toggleTaskFromQuickPanel(pageID: page.id, revision: page.revision, index: taskIndex)
            }
            controller.bridge.onQuickPanelRefresh = { [weak self] in self?.quickPanels.refreshDigests() }
            controller.bridge.onCollapse = { [weak self] in self?.quickPanels.fold() }
            button.image = StatusIcon.make()
            button.setAccessibilityLabel("Jot")
            button.sendAction(on: [.leftMouseUp, .rightMouseUp])
            button.target = self; button.action = #selector(toggleNote)
        }
        controller.onDockPulse = { [weak self] in
            guard let button = self?.statusItem.button, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
            button.wantsLayer = true
            let pulse = CAKeyframeAnimation(keyPath: "transform.scale")
            pulse.values = [1, 1.05, 1]; pulse.keyTimes = [0, 0.45, 1]; pulse.duration = 0.26
            button.layer?.add(pulse, forKey: "jotDockPulse")
        }
        controller.bridge.onHotKey = { [weak self] key in
            guard let self else { throw NoteError.invalidDocument }
            // 用户可以把旧的追加组合键改作普通呼出键；失败时还原旧的追加注册。
            let previousAppend = self.appendBinding.current
            self.appendBinding.dispose()
            do { try self.hotKeyBinding.apply(key) }
            catch {
                if let previousAppend { try? self.appendBinding.apply(previousAppend) }
                throw error
            }
            self.statusItem.button?.setAccessibilityHelp( "Jot · " + key.label + " · 右键打开操作菜单")
            self.controller.bridge.appendShortcut = "菜单栏右键 → 新建无格式正文"
            if key.modifiers & UInt32(shiftKey) == 0 {
                var append = key; append.modifiers |= UInt32(shiftKey); append.label = "⇧" + key.label
                if (try? self.appendBinding.apply(append)) != nil { self.controller.bridge.appendShortcut = append.label + " 新建无格式正文" }
            }
        }
        controller.bridge.onPageNames = { [weak self] names in
            let ids = PageDigest.ids
            let defaults = PageDigest.names
            for (index, item) in (self?.pageMenuItems ?? []).enumerated() { item.title = names[ids[index]] ?? defaults[index] }
        }
        if WidgetSnapshot.preview {
            statusItem.length = 42
            statusItem.button?.title = " β"
            statusItem.button?.imagePosition = .imageLeading
        } else { registerHotKey() }
        let launch = NSAppleEventManager.shared().currentAppleEvent
        let reason = launch?.paramDescriptor(forKeyword: keyAEPropData)?.enumCodeValue
        let userOpened = launch?.eventID == kAEOpenApplication && reason != keyAELaunchedAsLogInItem && reason != keyAELaunchedAsServiceItem
        presentNote(recordActivity: userOpened)
        if let link = pendingLink { pendingLink = nil; controller.bridge.widgetLink(link) }
    }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if terminationApproved { return .terminateNow }
        guard !terminationPending else { return .terminateCancel }
        terminationPending = true
        // 网页按钮在主执行器任务中触发退出；terminateLater 的嵌套事件循环会阻塞保存任务。
        // 先取消本轮退出，保持事件循环运行，确认写盘后再执行一次立即退出。
        Task {
            let saved = await controller.prepareToHide()
            terminationPending = false
            guard saved else { return }
            terminationApproved = true
            sender.terminate(nil)
        }
        return .terminateCancel
    }
    func applicationWillTerminate(_ notification: Notification) {
        hotKeyBinding.dispose(); appendBinding.dispose()
        if let eventHandler { RemoveEventHandler(eventHandler) }
    }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool { showNote(); return true }
    @objc private func toggleNote() {
        quickPanels.dismiss()
        if NSApp.currentEvent?.type == .rightMouseUp {
            let menu = NSMenu()
            for (title, action) in [("打开便签", #selector(showNote)), ("新建无格式正文", #selector(appendNote)), ("退出 Jot", #selector(NSApplication.terminate(_:)))] {
                let item = NSMenuItem(title: title, action: action, keyEquivalent: ""); item.target = action == #selector(NSApplication.terminate(_:)) ? NSApp : self; menu.addItem(item)
            }
            menu.insertItem(updater.makeUpdateMenuItem(), at: 2)
            statusItem.menu = menu; statusItem.button?.performClick(nil); statusItem.menu = nil; return
        }
        if controller.window.isVisible && controller.window.isKeyWindow { Task { await controller.hide() } }
        else { showNote() }
    }
    @objc func appendNote() { showNote(); controller.bridge.requestAppend() }
    @objc func previousNote() { controller.bridge.send(["type": "requestPageStep", "step": -1]) }
    @objc func nextNote() { controller.bridge.send(["type": "requestPageStep", "step": 1]) }
    @objc func findNote() { controller.bridge.send(["type": "requestSearch"]) }
    @objc func selectAllNoteText() {
        let webView = controller.bridge.webView
        if let responder = NSApp.keyWindow?.firstResponder as? NSView,
           responder === webView || responder.isDescendant(of: webView) {
            controller.bridge.selectAllText()
        } else {
            NSApp.sendAction(NSSelectorFromString("selectAll:"), to: nil, from: nil)
        }
    }
    @objc func saveNote() { controller.bridge.send(["type": "requestSave"]) }
    @objc func exportNote() { controller.exportNote() }
    @objc func showNote() {
        presentNote(recordActivity: true)
    }
    private func presentNote(recordActivity: Bool) {
        quickPanels.dismiss()
        controller.show(recordActivity: recordActivity) { [weak self] in
            guard let button = self?.statusItem?.button, let window = button.window, let screen = window.screen else { return nil }
            return (window.convertToScreen(button.convert(button.bounds, to: nil)), screen)
        }
    }
    @objc func hideSafely() { Task { await controller.hide() } }
    @objc private func selectPage(_ sender: NSMenuItem) { controller.selectPage(sender.tag) }
    private func registerHotKey() {
        var type = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        let context = Unmanaged.passUnretained(self).toOpaque()
        InstallEventHandler(GetApplicationEventTarget(), { _, event, context in
            guard let context else { return OSStatus(eventNotHandledErr) }
            var hotKeyID = EventHotKeyID()
            if let event { GetEventParameter(event, EventParamName(kEventParamDirectObject), EventParamType(typeEventHotKeyID), nil, MemoryLayout<EventHotKeyID>.size, nil, &hotKeyID) }
            MainActor.assumeIsolated {
                let owner = Unmanaged<AppDelegate>.fromOpaque(context).takeUnretainedValue()
                if hotKeyID.id == 2 { owner.appendNote() } else { owner.toggleNote() }
            }
            return noErr
        }, 1, &type, context, &eventHandler)
        do { try controller.bridge.onHotKey?(controller.bridge.settings.hotKey) }
        catch { controller.bridge.hotKeyError = error.localizedDescription }
    }
    private func applyShortcuts(_ keys: [String: HotKeySettings]) {
        for (action, key) in keys {
            guard let item = shortcutMenuItems[action] else { continue }
            item.keyEquivalent = AppShortcuts.letters[key.keyCode] ?? (key.keyCode == 123 ? "\u{f702}" : "\u{f703}")
            var mask: NSEvent.ModifierFlags = []
            for (bit, flag) in [(UInt32(256), NSEvent.ModifierFlags.command), (512, .shift), (2048, .option), (4096, .control)] {
                if key.modifiers & bit != 0 { mask.insert(flag) }
            }
            item.keyEquivalentModifierMask = mask
        }
    }
    private func buildMenu() {
        let menu = NSMenu()
        let app = NSMenu(); let root = NSMenuItem(); root.submenu = app; menu.addItem(root)
        let show = NSMenuItem(title: "打开便签", action: #selector(showNote), keyEquivalent: ""); show.target = self; app.addItem(show)
        app.addItem(updater.makeUpdateMenuItem())
        let automatic = NSMenuItem(title: "自动检查更新", action: #selector(AppUpdater.toggleAutomaticChecks(_:)), keyEquivalent: ""); automatic.target = updater; app.addItem(automatic)
        app.addItem(.separator()); app.addItem(withTitle: "退出 Jot", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let file = NSMenu(); let fileRoot = NSMenuItem(title: "文件", action: nil, keyEquivalent: ""); fileRoot.submenu = file; menu.addItem(fileRoot)
        for (index, name) in ["灵感", "工作", "日常", "阅读", "草稿", "随想", "生活"].enumerated() {
            let item = NSMenuItem(title: name, action: #selector(selectPage(_:)), keyEquivalent: String(index + 1)); item.tag = index; item.target = self; file.addItem(item); pageMenuItems.append(item)
        }
        file.addItem(.separator())
        let append = NSMenuItem(title: "新建无格式正文", action: #selector(appendNote), keyEquivalent: ""); append.target = self; file.addItem(append)
        let save = NSMenuItem(title: "立即保存", action: #selector(saveNote), keyEquivalent: "s"); save.target = self; file.addItem(save)
        let export = NSMenuItem(title: "导出当前页", action: #selector(exportNote), keyEquivalent: "e"); export.keyEquivalentModifierMask = [.command, .shift]; export.target = self; file.addItem(export)
        let close = NSMenuItem(title: "收起便签", action: #selector(hideSafely), keyEquivalent: "w"); close.target = self; file.addItem(close)
        let edit = NSMenu(); let editRoot = NSMenuItem(title: "编辑", action: nil, keyEquivalent: ""); editRoot.submenu = edit; menu.addItem(editRoot)
        for (title, action, key) in [("撤销", "undo:", "z"), ("剪切", "cut:", "x"), ("拷贝", "copy:", "c"), ("粘贴", "paste:", "v")] { edit.addItem(withTitle: title, action: Selector(action), keyEquivalent: key) }
        let selectAll = NSMenuItem(title: "全选", action: #selector(selectAllNoteText), keyEquivalent: "a"); selectAll.target = self; edit.addItem(selectAll)
        let redo = NSMenuItem(title: "重做", action: NSSelectorFromString("redo:"), keyEquivalent: "z"); redo.keyEquivalentModifierMask = [.command, .shift]; edit.insertItem(redo, at: 1)
        let find = NSMenuItem(title: "查找便签", action: #selector(findNote), keyEquivalent: "f"); find.target = self; edit.addItem(find)
        shortcutMenuItems["search"] = find; shortcutMenuItems["export"] = export
        for (id, title, action) in [("previous", "上一页", #selector(previousNote)), ("next", "下一页", #selector(nextNote))] {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: ""); item.target = self
            file.addItem(item); shortcutMenuItems[id] = item
        }
        NSApp.mainMenu = menu
    }
}
