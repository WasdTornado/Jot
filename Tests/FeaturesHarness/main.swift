import AppKit
import WebKit

// 使用真实 WKWebView 与临时仓库，测试代码不进入应用资源。
@MainActor func runFeatures() async throws {
    guard let path = ProcessInfo.processInfo.environment["TOT_NOTES_DATA_DIR"], path.contains("jot-features-") else { exit(2) }
    // 在隔离仓库预置一条后台待办，验证主程序收到小组件操作后能在退出前写完。
    let directory = URL(fileURLWithPath: path)
    let taskData = Data("""
        {"type":"doc","content":[{"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":false},"content":[{"type":"paragraph","content":[{"type":"text","text":"取快递"}]}]}]}]}
        """.utf8)
    let task = NoteSnapshot(schemaVersion: 1, pageID: "page-7", revision: 1, updatedAt: Date(),
                            document: try JSONDecoder().decode(JSONValue.self, from: taskData),
                            selection: EditorSelection(anchor: 3, head: 3))
    _ = try await NoteRepository(directory:directory).save(task)
    // 中间空项用于复现斜杠菜单误改整组列表，前后项分别带续行和嵌套列表。
    let listData = Data("""
        {"type":"doc","content":[{"type":"bulletList","content":[
          {"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"前项"},{"type":"hardBreak"},{"type":"text","text":"补充"}]}]},
          {"type":"listItem","content":[{"type":"paragraph"}]},
          {"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"后项"}]},
            {"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"子项"}]}]}]}]}
        ]}]}
        """.utf8)
    let list = NoteSnapshot(schemaVersion: 1, pageID: "page-6", revision: 1, updatedAt: Date(),
                            document: try JSONDecoder().decode(JSONValue.self, from: listData),
                            selection: EditorSelection(anchor: 12, head: 12))
    _ = try await NoteRepository(directory: directory).save(list)
    let controller = WindowController()
    let bridge = controller.bridge
    let view = bridge.webView
    func evaluate(_ code:String) async throws -> Any? {
        try await withCheckedThrowingContinuation { continuation in
            view.callAsyncJavaScript(code, arguments:[:], in:nil, in:.page) { result in
                continuation.resume(with:result)
            }
        }
    }
    func until(_ condition:String) async throws {
        for _ in 0..<120 {
            if (try? await evaluate("return Boolean(" + condition + ")")) as? Bool == true { return }
            try await Task.sleep(for:.milliseconds(40))
        }
        let status = try? await evaluate("return document.querySelector('#status')?.textContent + ' ' + document.querySelector('#turn-error')?.textContent")
        print("FAIL", condition, status ?? "", bridge.loadFailure ?? ""); exit(1)
    }
    func click(_ selector:String) async throws {
        _ = try await evaluate("document.querySelector('" + selector + "').click()")
    }
    func capture(_ name: String) async throws {
        guard let output = ProcessInfo.processInfo.environment["JOT_TEST_SNAPSHOT_DIR"] else { return }
        try await Task.sleep(for: .milliseconds(200))
        let image: NSImage = try await withCheckedThrowingContinuation { continuation in
            view.takeSnapshot(with:nil) { image,error in
                if let image { continuation.resume(returning:image) }
                else { continuation.resume(throwing:error ?? CocoaError(.fileReadUnknown)) }
            }
        }
        let file = URL(fileURLWithPath:output).appendingPathComponent(name+".png")
        try NSBitmapImageRep(data:image.tiffRepresentation!)!.representation(using:.png,properties:[:])!.write(to:file)
    }
    try await until("document.querySelector('#editor .tiptap[contenteditable=true]') && !document.querySelector('#guide').hidden")
    // 离屏 WebView 不保证动画帧推进，截图时固定到最终状态。
    if ProcessInfo.processInfo.environment["JOT_TEST_SNAPSHOT_DIR"] != nil {
        _ = try await evaluate("""
            const fixed = document.createElement('style')
            fixed.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'
            document.head.append(fixed)
            """)
    }
    try await until("document.querySelector('#guide p').textContent.includes('滑过圆点试读')")
    try await capture("guide-first")
    // 点击区域必须落在真正的按钮上，并为标题栏拖动留下独立空白。
    for width in [360, 386, 387, 420, 456, 457, 480] {
        view.setFrameSize(NSSize(width: width, height: 468))
        try await until("""
            innerWidth === \(width) && (() => {
                const box = id => document.querySelector(id).getBoundingClientRect()
                const icons = box('.toolbar-leading'), pages = box('.page-tabs'), actions = box('.toolbar-actions')
                return icons.right < pages.left && actions.left - pages.right >= 20 &&
                    Math.abs(pages.x + pages.width / 2 - innerWidth / 2) < 1 &&
                    [...document.querySelectorAll('.window-toolbar button')].every(button => {
                        const r = button.getBoundingClientRect()
                        return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button') === button
                    })
            })()
        """)
    }
    try await until("""
        [...document.querySelectorAll('.window-toolbar .icon-button')].map(b=>b.id).join(',') ===
            'close,collapse-note,search-button,window-mode,pin-button'
        """)
    try await until("""
        (() => {
            const cursor = selector => getComputedStyle(document.querySelector(selector)).cursor
            return cursor('.window-toolbar') === 'grab' && cursor('#window-mode') === 'grab' &&
                ['#close','#collapse-note','#search-button','.page-tab','#pin-button','#skins-button']
                    .every(selector => cursor(selector) === 'pointer')
        })()
        """)
    print("PASS：顶栏拖动区与模式键为拖拽手，操作按钮与圆点为点击手")
    guard let handle = controller.window.contentView?.subviews.compactMap({ $0 as? WindowDragHandle }).first else {
        print("FAIL：缺少拖动热区"); exit(1)
    }
    guard handle.toolTip == nil else { print("FAIL：拖动热区仍有悬停说明"); exit(1) }
    try await until("!document.querySelector('.note-window [title], [role=tooltip]')")
    // 第一个右侧图标可直接拖动，图钉仍由网页处理。
    // WebKit 异步报告控件边界，等最后一次调整宽度的消息到达。
    controller.bridge.send(["type":"focusEditor"])
    for _ in 0..<50 {
        if !handle.isHidden && handle.modeArea.contains(NSPoint(x:421, y:handle.bounds.midY)) { break }
        try await Task.sleep(for: .milliseconds(20))
    }
    let hand = NSPoint(x:421, y:handle.frame.midY)
    let pin = NSPoint(x:450, y:handle.frame.midY)
    guard handle.hitTest(hand) === handle, handle.hitTest(pin) == nil else {
        print("FAIL：拖拽图标与置顶按钮的原生热区错误", handle.frame, handle.modeArea); exit(1)
    }
    let modeClick = handle.onModeClick
    var toggles = 0
    handle.onModeClick = { toggles += 1 }
    func handEvent(_ type: NSEvent.EventType, _ offset: CGFloat = 0) -> NSEvent {
        NSEvent.mouseEvent(with: type, location: NSPoint(x:hand.x + offset,y:hand.y),
            modifierFlags: [], timestamp:ProcessInfo.processInfo.systemUptime, windowNumber:controller.window.windowNumber,
            context:nil, eventNumber:1, clickCount:1, pressure:1)!
    }
    handle.mouseDown(with: handEvent(.leftMouseDown))
    handle.mouseUp(with: handEvent(.leftMouseUp))
    guard toggles == 1 else { print("FAIL：小手单击没有切换模式"); exit(1) }
    let (begin, move, end) = (handle.onDragStart, handle.onDrag, handle.onDragEnd)
    var dragged: CGFloat = 0
    handle.onDragStart = nil; handle.onDragEnd = nil; handle.onDrag = { dragged = $0.x }
    handle.mouseDown(with: handEvent(.leftMouseDown))
    handle.mouseDragged(with: handEvent(.leftMouseDragged, -15))
    handle.mouseUp(with: handEvent(.leftMouseUp, -15))
    guard toggles == 1, dragged == -15 else { print("FAIL：拖拽小手误切换模式"); exit(1) }
    handle.onModeClick = modeClick; handle.onDragStart = begin; handle.onDrag = move; handle.onDragEnd = end
    try await click("#guide-next")
    try await until("document.body.dataset.guide === 'float'")
    try await click("#guide-next")
    try await until("document.body.dataset.guide === 'theme'")
    for width in [360, 420, 480] {
        view.setFrameSize(NSSize(width:width,height:468))
        try await until("innerWidth === \(width)")
        _ = try await evaluate("""
            const button = document.querySelector('#skins-button')
            const r = button.getBoundingClientRect()
            window.palettePoint = [r.x + r.width / 2, r.y + r.height / 2]
            window.originalSkin = document.body.dataset.skin
            window.paperBottom = document.querySelector('#editor').getBoundingClientRect().bottom
            button.click()
            // 离屏 WebKit 可能停在展开动画首帧，按展开后的纸样区域检查点击。
            for (const animation of document.querySelector('.skin-samples').getAnimations()) {
                if (animation.animationName === 'show-papers') animation.finish()
            }
            """)
        try await until("""
            (() => {
                const bar = document.querySelector('#skins').getBoundingClientRect()
                const tiles = [...document.querySelectorAll('#skins [data-preview-skin]')]
                const at = (x,y) => document.elementFromPoint(x,y)?.closest('button')
                return at(...window.palettePoint)?.id === 'skins-button' && document.body.dataset.skin === window.originalSkin &&
                    bar.top >= window.paperBottom && document.querySelector('#editor').getBoundingClientRect().bottom === window.paperBottom &&
                    tiles.length === 11 && tiles.every(tile => {
                        const r = tile.getBoundingClientRect()
                        return r.width >= 24 && at(r.x+r.width/2,r.y+r.height/2) === tile
                    })
            })()
        """)
        _ = try await evaluate("document.querySelector('[data-preview-skin=ink]').dispatchEvent(new MouseEvent('pointerenter'))")
        try await until("document.body.dataset.skin === 'ink'")
        try await capture("skin-bar-\(width)")
        // 复制纸样模拟将来的长列表，检查滚轮、遮挡和最右侧按钮。
        guard try await evaluate("""
            const list = document.querySelector('.skin-samples')
            const extra = [...list.children].map(tile=>tile.cloneNode(true))
            list.append(...extra)
            const wheel = deltaY => list.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY}))
            const max = list.scrollWidth - list.clientWidth
            wheel(1000)
            const reached = max > 0 && Math.abs(list.scrollLeft - max) < 1
            wheel(-1000)
            extra.forEach(tile=>tile.remove())
            list.dispatchEvent(new MouseEvent('pointerleave'))
            const target = document.elementFromPoint(...window.palettePoint)?.closest('button')
            target?.click()
            return reached && list.scrollLeft === 0 && target?.id === 'skins-button'
        """) as? Bool == true else { print("FAIL：滚轮横移或调色板原位关闭失败"); exit(1) }
        try await until("document.querySelector('#skins').hidden && document.body.dataset.skin === window.originalSkin")
    }
    print("PASS：调色板原位开关、十一款纸样无遮挡、长列表滚轮双向横移")
    try await click("#skins-button")
    try await click("[data-preview-skin=sea]")
    try await until("document.body.dataset.skin === 'sea' && document.body.dataset.guide === 'task'")
    try await click("#guide-prev")
    try await until("document.body.dataset.guide === 'theme'")
    try await click("#guide-skip")
    try await click("#skins-button")
    guard try await evaluate("""
        const close = document.querySelector('#close-skins')
        document.querySelector('[data-preview-skin=mint]').focus()
        close.focus()
        if (document.body.dataset.skin !== 'sea') return false
        close.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowLeft', bubbles:true, cancelable:true}))
        if (document.body.dataset.skin !== 'citrus') return false
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
            key:'ArrowRight', code:'ArrowRight', metaKey:true, altKey:true, bubbles:true, cancelable:true
        }))
        return document.querySelector('#skins').hidden && document.body.dataset.skin === 'sea'
        """) as? Bool == true else { print("FAIL：调色板键盘预览或翻页冲突"); exit(1) }
    try await until("document.querySelector('[data-page=page-4]').getAttribute('aria-current') === 'page'")
    try await click("[data-page=page-1]")
    try await until("document.querySelector('[data-page=page-1]').getAttribute('aria-current') === 'page'")
    print("PASS：调色板退出试色后还原、关闭键向左及组合键翻页")
    try await click("#skins-button")
    try await click("[data-preview-skin=ink]")
    try await capture("palette-closed")
    try await click("#skins-button")
    try await capture("palette-open")
    try await click("[data-preview-skin=moon]")
    try await click("#notes-button")
    try await capture("notes-menu")
    try await until("document.querySelector('#turn-page').hidden")
    _ = try await evaluate("document.querySelector('#turn-page').click()")
    try await until("!document.querySelector('#empty-page-toast').hidden && document.querySelector('#error-banner').hidden")
    try await capture("empty-toast")
    try await until("document.querySelector('#empty-page-toast').hidden")
    for (button, pane) in [("settings","settings"),("help","help-panel"),("search","search-panel")] {
        if button == "settings" { try await click("#notes-button") }
        try await click("#" + button + "-button")
        try await until("!document.querySelector('#" + pane + "').hidden && getComputedStyle(document.querySelector('.note-window'),'::before').display === 'none'")
        if pane == "settings" {
            try await until("""
                (() => {
                    const guide = document.querySelector('#guide-replay')
                    guide.scrollIntoView({ block: 'nearest' })
                    const replay = guide.getBoundingClientRect()
                    return !document.querySelector('#login-message,#usage-toggle,#hover-delay,#widget-private') &&
                        !!document.querySelector('#backup-export') && !!document.querySelector('#backup-import') &&
                        document.elementFromPoint(replay.x+12,replay.y+12)?.closest('button') === guide
                })()
            """)
        }
        try await capture(pane)
    }
    try await click("#skins-button")
    try await click("[data-preview-skin=sea]")
    try await until("!document.querySelector('.note-window').classList.contains('has-pane')")
    _ = try await evaluate("""
        const editor=document.querySelector('#editor .tiptap')
        editor.focus()
        document.execCommand('insertText',false,'海边的灯塔')
        """)
    try await bridge.flush()
    try await click("#search-button")
    _ = try await evaluate("""
        const input = document.querySelector('#search-input')
        input.value = '海边'
        input.dispatchEvent(new Event('input'))
        """)
    try await until("document.querySelector('#search-results mark')?.textContent === '海边'")
    _ = try await evaluate("""
        const input = document.querySelector('#search-input')
        input.value = '灯塔'
        input.dispatchEvent(new Event('input'))
        input.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter',bubbles:true}))
        """)
    try await until("document.querySelector('#search-panel').hidden")
    try await until("getSelection().toString() === '灯塔' && document.activeElement.matches('#editor .tiptap')")
    bridge.send(["type":"widgetToggle", "pageID":task.pageID, "revision":task.revision, "index":0])
    try await bridge.flush()
    let diskPages = await NoteRepository(directory:directory).digests(names:[:], redact:false)
    guard diskPages.first(where:{ $0.id == task.pageID })?.tasks.first?.done == true else {
        print("FAIL：小组件勾选没有在退出确认前保存"); exit(1)
    }
    try await until("document.querySelector('[data-page=page-1]').getAttribute('aria-current') === 'page'")
    print("PASS：临时仓库快速改词回车、后台勾选待办与退出前磁盘复读")
    if ProcessInfo.processInfo.environment["JOT_TEST_SNAPSHOT_DIR"] != nil {
        for skin in ["sea","sakura","manuscript","moon","ink","citrus"] {
            try await click("#skins-button")
            try await click("[data-preview-skin=\(skin)]")
            try await until("document.body.dataset.skin === '\(skin)'")
            _ = try await evaluate("""
                const img = new Image()
                img.src = 'assets/skins/\(skin).webp'
                await img.decode()
                await document.fonts.ready
                await new Promise(resolve => setTimeout(resolve,100))
                """)
            try await capture(skin)
        }
    }
    try await click("[data-page=page-3]")
    try await until("document.querySelector('[data-page=page-3]').getAttribute('aria-current') === 'page'")
    _ = try await evaluate("document.querySelector('[data-page=page-1]').dispatchEvent(new MouseEvent('pointerenter'))")
    try await until("document.querySelector('#page-preview').textContent.includes('灯塔') && document.querySelector('#current-page-name').textContent === '日常'")
    try await capture("read-page")
    _ = try await evaluate("document.querySelector('.page-tabs').dispatchEvent(new MouseEvent('pointerleave'))")
    try await until("document.querySelector('#page-preview').hidden && document.querySelector('#current-page-name').textContent === '工作'")
    try await click("[data-page=page-1]")
    try await until("document.querySelector('[data-page=page-1]').getAttribute('aria-current') === 'page'")
    let pages = await bridge.digests()
    guard pages[2].title == "海边的灯塔" else { print("FAIL：原生写入", pages[2].title); exit(1) }
    try await click("#turn-page")
    try await until("document.querySelector('#turn-dialog').open")
    try await click("#turn-form .primary")
    try await until("""
        (() => {
            const toast = document.querySelector('#turn-toast').getBoundingClientRect()
            const undo = document.querySelector('#turn-undo')
            const r = undo.getBoundingClientRect()
            return toast.top >= 44 && toast.bottom < 96 && Math.abs(toast.left + toast.width/2 - innerWidth/2) < 1 &&
                document.elementFromPoint(r.x + r.width/2, r.y + r.height/2) === undo
        })()
    """)
    try await capture("archive-toast")
    try await bridge.flush()
    let after = await bridge.digests()
    guard after[2].lines.isEmpty else { print("FAIL：归档后未清空"); exit(1) }
    _ = try await evaluate("const undo = document.querySelector('#turn-undo'); undo.click(); undo.click()")
    try await until("document.querySelector('#editor .tiptap[contenteditable=true]').textContent.includes('海边') && document.querySelector('#error-banner').hidden")
    try await click("#turn-page")
    try await click("#turn-form .primary")
    try await until("!document.querySelector('#turn-toast').hidden")
    let shown = ContinuousClock.now
    try await until("document.querySelector('#turn-toast').hidden")
    let duration = shown.duration(to: .now)
    guard duration >= .milliseconds(4700), duration < .milliseconds(5800) else {
        print("FAIL：归档轻提示显示时长", duration); exit(1)
    }
    print("PASS：归档轻提示顶部居中，撤销可点击，显示时长", duration)
    try await click("#notes-button")
    try await click("#history-button")
    try await until("document.querySelector('#filed-list button')")
    try await click("#filed-list button")
    try await click("#filed-restore")
    try await click("#confirm-accept")
    try await until("document.querySelector('#history-panel').hidden && document.querySelector('#editor .tiptap[contenteditable=true]').textContent.includes('灯塔')")
    // 先验证撤销快捷键确实生效，再验证连续撤销不会抹掉刚恢复的正文。
    _ = try await evaluate("""
        const editor = document.querySelector('#editor .tiptap[contenteditable=true]')
        editor.focus()
        document.execCommand('insertText', false, '临时输入')
        """)
    try await until("document.querySelector('#editor .tiptap[contenteditable=true]').textContent.includes('临时输入')")
    for _ in 0..<2 {
        _ = try await evaluate("""
            document.querySelector('#editor .tiptap[contenteditable=true]').dispatchEvent(
                new KeyboardEvent('keydown', {key:'z',code:'KeyZ',metaKey:true,bubbles:true,cancelable:true}))
            """)
        try await until("document.querySelector('#editor .tiptap[contenteditable=true]').textContent === '海边的灯塔'")
    }
    try await bridge.flush()
    let restoredPages = await NoteRepository(directory:directory).digests(names:[:], redact:false)
    guard restoredPages[2].title == "海边的灯塔" else { print("FAIL：连续撤销清空了已恢复正文"); exit(1) }
    print("PASS：归档恢复后连续撤销只回退新增文字，磁盘正文保持完整")
    let saved = try await NoteRepository(directory:URL(fileURLWithPath:path)).filedPages()
    guard saved.count == 1, saved[0].title == "海边的灯塔" else { print("FAIL：归档丢失"); exit(1) }
    print("PASS：独立 WKWebView 工具栏热区、首次引导、主题、写盘、归档、撤销与恢复")
    try await click("#notes-button")
    try await click("#settings-button")
    try await capture("settings-light")
    try await click("#guide-replay")
    try await until("document.body.dataset.guide === 'pages' && document.querySelector('#settings').hidden")
    for _ in 0..<3 { try await click("#guide-next") }
    try await until("document.body.dataset.guide === 'task'")
    try await capture("guide-last")
    guard try await evaluate("""
        document.querySelector('#guide-next').click()
        const sparks = document.querySelector('.guide-fireworks')
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return !sparks
        return !!sparks && getComputedStyle(sparks).pointerEvents === 'none' &&
            sparks.getAttribute('aria-hidden') === 'true' && !sparks.closest('#editor')
        """) as? Bool == true else { print("FAIL：引导烟花缺失或挡住操作"); exit(1) }
    try await until("document.querySelector('#guide').hidden && !document.querySelector('.guide-fireworks')")
    try await bridge.flush()
    let guided = await bridge.digests()
    guard guided[2].title == "海边的灯塔", guided[2].tasks.count == 1,
          let example = guided[2].tasks.first, !example.done,
          example.text == "恭喜你，你已完成全部教程，现在开始愉快使用吧！" else {
        print("FAIL：引导待办未正确保存或原文丢失"); exit(1)
    }
    try await capture("guide-task")
    print("PASS：重播引导后在原文末尾保存一条未完成的祝贺待办")
    try await click("[data-page=page-6]")
    try await until("document.querySelector('#editor .tiptap[contenteditable=true] > ul > li:nth-child(2) p')")
    _ = try await evaluate("""
        const editor = document.querySelector('#editor .tiptap[contenteditable=true]')
        editor.focus()
        getSelection().collapse(editor.querySelector(':scope > ul > li:nth-child(2) p'), 0)
        document.execCommand('insertText', false, '/')
        """)
    try await until("document.querySelector('.slash-option')")
    _ = try await evaluate("""
        Array.from(document.querySelectorAll('.slash-option')).find(row => row.textContent === '待办列表').click()
        """)
    try await until("""
        (() => {
            const editor = document.querySelector('#editor .tiptap[contenteditable=true]')
            return editor.querySelectorAll('input[type=checkbox]').length === 1 &&
                editor.querySelector(':scope > ul:first-child li p br') &&
                editor.querySelector(':scope > ul:last-child li ul li')?.textContent === '子项' &&
                getSelection().anchorNode?.parentElement?.closest('li[data-type=taskItem]')
        })()
        """)
    _ = try await evaluate("document.execCommand('insertText', false, '单项待办')")
    try await until("document.querySelector('#editor .tiptap[contenteditable=true] li[data-type=taskItem] p')?.textContent === '单项待办'")
    try await bridge.flush()
    let savedList = try await NoteRepository(directory: directory).load(pageID: list.pageID)?.snapshot.document
    guard case .array(let blocks) = savedList?["content"],
          blocks.map({ $0["type"] }) == [.string("bulletList"), .string("taskList"), .string("bulletList")],
          case .array(let tasks) = blocks[1]["content"], tasks.count == 1 else {
        print("FAIL：列表中间插入待办后磁盘分组错误"); exit(1)
    }
    print("PASS：斜杠菜单仅转换当前项，保留前后列表、子层级和输入位置，写盘后仍为单条待办")
    try await click("[data-page=page-1]")
    try await until("document.querySelector('[data-page=page-1]').getAttribute('aria-current') === 'page'")
    try await click("#notes-button")
    try await click("#settings-button")
    try await click("#guide-replay")
    try await click("#guide-next")
    try await until("document.body.dataset.guide === 'float'")
    try await checkStrip(controller) {
        try await click("#collapse-note")
    }
    try await until("document.body.dataset.guide === 'theme'")
    try await click("#guide-skip")
    withExtendedLifetime(controller) {}
}

// 在进程内把鼠标事件交给实际的折叠条，不移动系统指针，不使用用户便签。
@MainActor private func checkStrip(_ controller: WindowController, collapse: () async throws -> Void) async throws {
    guard let screen = NSScreen.main else { throw CocoaError(.featureUnsupported) }
    let panels = QuickPanels()
    let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    defer { controller.bridge.onCollapse = nil; panels.dismiss(); NSStatusBar.system.removeStatusItem(item) }
    guard let button = item.button else { throw CocoaError(.featureUnsupported) }
    panels.bind(button, to: controller)
    var opened: [Int] = []
    panels.open = { opened.append($0) }
    controller.window.setFrameOrigin(NSPoint(x:screen.visibleFrame.midX - 240, y:screen.visibleFrame.midY - 200))
    controller.window.orderFrontRegardless()
    controller.bridge.onCollapse = { panels.fold() }
    try await collapse()
    for _ in 0..<100 where !panels.isFolded { try await Task.sleep(for: .milliseconds(30)) }
    try await Task.sleep(for:.milliseconds(240))
    guard let strip = NSApp.windows.first(where: { $0.title == "Jot 极简折叠" && $0.isVisible }) else {
        print("FAIL：折叠条未出现"); exit(1)
    }
    func send(_ type: NSEvent.EventType, _ point: NSPoint) {
        let event = NSEvent.mouseEvent(with: type, location: strip.convertPoint(fromScreen:point),
            modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
            windowNumber: strip.windowNumber, context:nil, eventNumber:1, clickCount:1, pressure:1)!
        strip.sendEvent(event)
    }
    let start = NSPoint(x:strip.frame.midX + 40, y:strip.frame.midY)
    let end = NSPoint(x:start.x + 62, y:start.y - 75)
    send(.leftMouseDown, start)
    send(.leftMouseDragged, end)
    send(.leftMouseUp, end)
    guard opened.isEmpty, panels.isFolded, abs(strip.frame.midY - end.y) < 1 else {
        print("FAIL：移动后误展开或位置错误"); exit(1)
    }
    let dot = NSPoint(x:strip.frame.minX + 22, y:strip.frame.midY)
    send(.leftMouseDown, dot)
    send(.leftMouseDragged, start)
    send(.leftMouseDragged, dot)
    send(.leftMouseUp, dot)
    guard opened.isEmpty else { print("FAIL：圆点拖回原处时意外展开"); exit(1) }
    func click(_ x: CGFloat, _ dy: CGFloat = 0) {
        let point = NSPoint(x: strip.frame.minX + x, y: strip.frame.midY + dy)
        send(.leftMouseDown, point)
        send(.leftMouseUp, point)
    }
    // 页名、待办数、空白、圆点之间和按钮上下留白都不能展开。
    for x: CGFloat in [4, 32, 151, 166, 212, 257, 306] { click(x) }
    click(22, 17)
    click(290, -18)
    guard opened.isEmpty, panels.isFolded else { print("FAIL：折叠条非按钮区域误展开"); exit(1) }
    let expand = NSPoint(x: strip.frame.maxX - 20, y: strip.frame.midY)
    send(.leftMouseDown, expand)
    send(.leftMouseDragged, NSPoint(x: expand.x - 25, y: expand.y))
    send(.leftMouseDragged, expand)
    send(.leftMouseUp, expand)
    guard opened.isEmpty else { print("FAIL：拖动放大按钮误展开"); exit(1) }
    click(290)
    guard let selected = PageDigest.ids.firstIndex(of: controller.bridge.settings.pageID),
          opened == [selected] else { print("FAIL：放大按钮未打开当前页"); exit(1) }
    opened.removeAll()
    for index in 0..<7 { click(22.5 + CGFloat(index) * 19) }
    guard opened == Array(0..<7) else { print("FAIL：点按圆点未打开对应页"); exit(1) }
    print("PASS：折叠条仅圆点和放大按钮展开，拖动、折返和空白点击保持折叠")
}

MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    Task { @MainActor in
        do { try await runFeatures(); exit(0) }
        catch { print("FAIL", error); exit(1) }
    }
    NSApplication.shared.run()
}
