import AppKit
import SwiftUI

// 预览和折叠窗口都不接管当前应用的键盘焦点。
@MainActor private final class ReadingPanel: NSPanel {
    var stripPointer: ((NSEvent) -> Void)?
    var wheel: ((Int) -> Void)?
    private var lastWheel: TimeInterval = 0
    init(title: String) {
        super.init(contentRect:.zero, styleMask:[.borderless,.nonactivatingPanel], backing:.buffered, defer:false)
        self.title = title
        backgroundColor = .clear; isOpaque = false; hasShadow = true
        hidesOnDeactivate = false; isReleasedWhenClosed = false
        level = .floating; collectionBehavior = [.canJoinAllSpaces,.fullScreenAuxiliary]
    }
    override func sendEvent(_ event: NSEvent) {
        // 折叠条独占一次完整按压，避免拖动结束时按钮再次响应松手。
        if let stripPointer, [.leftMouseDown, .leftMouseDragged, .leftMouseUp].contains(event.type) {
            stripPointer(event)
            return
        }
        if event.type == .scrollWheel {
            if event.momentumPhase.isEmpty, event.timestamp - lastWheel > 0.18, event.scrollingDeltaY != 0 {
                lastWheel = event.timestamp; wheel?(event.scrollingDeltaY < 0 ? 1 : -1)
            }
            return
        }
        super.sendEvent(event)
    }
}

@MainActor private final class PreviewState: ObservableObject {
    var moving = false
    @Published var index: Int
    @Published var pages: [PageDigest]
    let image: NSImage?
    let dark: Bool
    init(_ pages: [PageDigest], settings: AppSettings) {
        self.pages = pages
        index = PageDigest.ids.firstIndex(of: settings.pageID) ?? 2
        dark = settings.skin == "moon" || settings.theme == "dark" ||
            (settings.theme == "system" && NSApp.effectiveAppearance.bestMatch(from:[.darkAqua,.aqua]) == .darkAqua)
        if settings.decorations, AppSettings.skinIDs.contains(settings.skin),
           let url = Bundle.main.url(forResource:settings.skin,withExtension:"webp",subdirectory:"assets/skins") {
            image = NSImage(contentsOf:url)
        } else { image = nil }
    }

    func toggle(pageID: String, taskIndex: Int) {
        guard let pageIdx = pages.firstIndex(where: { $0.id == pageID }),
              let taskIdx = pages[pageIdx].tasks.firstIndex(where: { $0.index == taskIndex }) else { return }
        let old = pages[pageIdx].tasks[taskIdx]
        let nextDone = !old.done
        pages[pageIdx].tasks[taskIdx] = PageDigest.Item(index: old.index, text: old.text, done: nextDone)
        pages[pageIdx].remaining = max(0, pages[pageIdx].remaining + (nextDone ? -1 : 1))
        pages[pageIdx].revision += 1
    }
}

// 绘制和点击共用同一组尺寸，文字长度不影响两端按钮的位置。
private enum StripLayout {
    static let bounds = CGRect(x:0, y:0, width:310, height:46)
    static let leading: CGFloat = 13
    static let trailing: CGFloat = 8
    static let dotWidth: CGFloat = 19
    static let dotRadius: CGFloat = 8
    static let expandSize: CGFloat = 24

    enum Target: Equatable { case dot(Int), expand }

    static func target(at point: CGPoint, in frame: CGRect, count: Int) -> Target? {
        let x = point.x - frame.minX - leading
        let dy = point.y - frame.midY
        let dot = Int(floor(x / dotWidth))
        if (0..<count).contains(dot), hypot(x - (CGFloat(dot) + 0.5) * dotWidth, dy) <= dotRadius {
            return .dot(dot)
        }
        let expand = CGRect(x: frame.maxX - trailing - expandSize, y: frame.midY - expandSize / 2,
                            width: expandSize, height: expandSize)
        return expand.contains(point) ? .expand : nil
    }
}

// 由系统维护按钮的光标热区，移出窗口或视图销毁时无需手动恢复。
private struct ActionCursor: NSViewRepresentable {
    final class Region: NSView {
        override func hitTest(_ point: NSPoint) -> NSView? { nil }
        override func resetCursorRects() {
            addCursorRect(visibleRect, cursor: .pointingHand)
        }
    }
    func makeNSView(context: Context) -> Region { Region() }
    func updateNSView(_ view: Region, context: Context) {}
}

private struct QuickView: View {
    enum Mode { case strip, summary, menu }
    @ObservedObject var state: PreviewState
    let mode: Mode
    let open: (Int) -> Void
    let toggleTask: ((PageDigest, Int) -> Void)?
    private var page: PageDigest { state.pages[state.index] }
    private var strip: Bool { mode == .strip }

    private var dots: some View {
        HStack(spacing:0) {
            ForEach(state.pages.indices, id:\.self) { i in
                let value = PageDigest.colors[i]
                let color = Color(red:Double(value >> 16)/255,green:Double(value >> 8 & 255)/255,blue:Double(value & 255)/255)
                let selected = state.index == i
                Button { open(i) } label: {
                    Circle().fill(color.opacity(selected ? 1 : 0.16))
                        .overlay(Circle().stroke(color,lineWidth:1))
                        .overlay(Circle().inset(by:-3).stroke(color,lineWidth:selected ? 1.4 : 0))
                        .frame(width:strip ? 10 : 14,height:strip ? 10 : 14)
                        .frame(width:strip ? StripLayout.dotWidth : 34,height:32).contentShape(Rectangle())
                }
                .accessibilityLabel(state.pages[i].name)
                .background { if !strip { ActionCursor() } }
                .onHover { over in if over && !state.moving { state.index = i } }
            }
        }
    }
    private var previewContent: some View {
        VStack(alignment:.leading,spacing:7) {
            if mode == .menu {
                HStack {
                    Text(String(format:"%02d   %@",state.index+1,page.name))
                    Spacer()
                    Text("\(page.remaining) 项待办  〉")
                }.font(.caption).foregroundStyle(.secondary)
            }
            Text(page.title).font(.system(size:15,weight:.semibold))
            let todo = page.tasks.filter { !$0.done }
            if !page.hidden {
                if todo.isEmpty {
                    if let line = page.lines.dropFirst().first {
                        Text(line).foregroundStyle(.secondary)
                    } else if !page.tasks.isEmpty {
                        Text("待办已全部完成").foregroundStyle(.secondary)
                    } else if mode == .menu {
                        Text("点击开始书写").foregroundStyle(.secondary)
                    }
                } else {
                    ForEach(todo.prefix(mode == .menu ? 1 : 3), id:\.index) { task in
                        if mode == .summary, let toggleTask {
                            Button {
                                let snapshot = page
                                state.toggle(pageID: snapshot.id, taskIndex: task.index)
                                toggleTask(snapshot, task.index)
                            } label: {
                                Label(task.text, systemImage: task.done ? "checkmark.circle.fill" : "circle")
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .contentShape(Rectangle())
                            }
                            .accessibilityLabel(task.done ? "取消完成：\(task.text)" : "标记完成：\(task.text)")
                            .background { ActionCursor() }
                        } else {
                            Label(task.text,systemImage:"circle")
                        }
                    }
                }
            }
        }.lineLimit(1).frame(maxWidth:.infinity,alignment:.leading).contentShape(Rectangle())
    }

    var body: some View {
        VStack(alignment:.leading,spacing:8) {
            if strip {
                HStack(spacing:10) {
                    dots.fixedSize()
                    HStack(spacing:6) {
                        Text(page.name).fontWeight(.semibold).lineLimit(1)
                        Text("\(page.remaining) 项待办").font(.caption).foregroundStyle(.secondary).fixedSize()
                        Spacer(minLength:0)
                    }
                    Button { open(state.index) } label: {
                        Image(systemName:"arrow.up.left.and.arrow.down.right")
                            .frame(width:StripLayout.expandSize,height:StripLayout.expandSize)
                            .contentShape(Rectangle())
                    }
                    .accessibilityLabel("展开便签")
                }
            } else if mode == .menu {
                dots.frame(maxWidth:.infinity)
                Divider()
                Button { open(state.index) } label: { previewContent }
                    .background { ActionCursor() }
            } else {
                previewContent
            }
        }
        .buttonStyle(.plain)
        .padding(.leading, strip ? StripLayout.leading : 18)
        .padding(.trailing, strip ? StripLayout.trailing : 18)
        .frame(maxWidth:.infinity,maxHeight:.infinity)
        .background {
            ZStack {
                Color(nsColor:.windowBackgroundColor)
                if let image = state.image {
                    Image(nsImage:image).resizable().scaledToFill().opacity(state.dark ? 0.15 : 0.4)
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius:strip ? 15 : 19,style:.continuous))
        .onContinuousHover { phase in
            guard strip, !state.moving, case .active(let point) = phase else { return }
            // 圆点的实际点击范围小于布局占位，沿用按下和松手时的判定。
            let hit = StripLayout.target(at: point, in: StripLayout.bounds, count: state.pages.count)
            (hit == nil ? NSCursor.openHand : NSCursor.pointingHand).set()
        }
        .environment(\.colorScheme,state.dark ? .dark : .light)
    }
}

@MainActor final class QuickPanels: NSResponder {
    private let strip = ReadingPanel(title:"Jot 极简折叠")
    private let peek = ReadingPanel(title:"Jot 悬停预览")
    private weak var button: NSStatusBarButton?
    private weak var controller: WindowController?
    private var pending: Task<Void,Never>?
    private var monitor: Timer?
    private var state: PreviewState?
    private var awaySince: Date?
    private var overSince: Date?
    private var gesture: StripGesture?
    private var waitForExit = false
    private var origin: NSPoint = .zero
    private var folding = false
    private var inFlightToggles = 0
    var open: ((Int)->Void)?
    var toggleTask: ((PageDigest, Int) -> Void)?
    var isFolded: Bool { strip.isVisible }

    func refreshDigests() {
        if inFlightToggles > 0 { inFlightToggles -= 1 }
        guard inFlightToggles == 0, isFolded, let controller else { return }
        Task { [weak self] in
            let pages = await controller.bridge.digests()
            guard let self, self.inFlightToggles == 0, self.isFolded, let state = self.state, pages.count == state.pages.count else { return }
            state.pages = pages
        }
    }

    func bind(_ button: NSStatusBarButton, to controller: WindowController) {
        self.button = button; self.controller = controller
        button.addTrackingArea(NSTrackingArea(rect:.zero,options:[.activeAlways,.inVisibleRect,.mouseEnteredAndExited],owner:self,userInfo:nil))
        strip.isMovable = false
        strip.stripPointer = { [weak self] in self?.handleStripPointer($0) }
        for panel in [strip,peek] {
            panel.wheel = { [weak self] step in
                if let state = self?.state, !state.moving { state.index = (state.index + step + 7) % 7 }
            }
        }
    }
    private func handleStripPointer(_ event: NSEvent) {
        guard let state else { return }
        let point = strip.convertPoint(toScreen: event.locationInWindow)
        if event.type == .leftMouseDown {
            gesture = StripGesture(start: point, frame: strip.frame)
            state.moving = true
            return
        }
        guard var current = gesture else { return }
        let released = event.type == .leftMouseUp
        let target = current.move(to: point)
        gesture = released ? nil : current
        state.moving = !released
        if let target {
            if !released { NSCursor.closedHand.set() }
            if !waitForExit {
                peek.orderOut(nil)
                overSince = nil
                waitForExit = true
            }
            let screens = NSScreen.screens.map(\.visibleFrame)
            strip.setFrameOrigin((WindowPlacement.floating(frame: target, screens: screens) ?? target).origin)
            if released {
                let hit = StripLayout.target(at: point, in: strip.frame, count: state.pages.count)
                (strip.frame.contains(point) ? (hit == nil ? NSCursor.openHand : .pointingHand) : .arrow).set()
            }
        } else if released {
            // 在同一控件上按下并松开才展开，留白仍可用来拖动。
            guard let hit = StripLayout.target(at: current.start, in: current.frame, count: state.pages.count),
                  hit == StripLayout.target(at: point, in: strip.frame, count: state.pages.count) else { return }
            switch hit {
            case .dot(let index): open?(index)
            case .expand: open?(state.index)
            }
        }
    }

    private var anchor: NSRect? {
        guard let button, let window = button.window else { return nil }
        return window.convertToScreen(button.convert(button.bounds,to:nil))
    }
    override func mouseEntered(with event: NSEvent) {
        guard let controller, !controller.visibleOnActiveSpace, controller.bridge.settings.hoverPreview,
              !folding, !isFolded, !peek.isVisible, button?.isHighlighted != true else { return }
        pending?.cancel()
        pending = Task { [weak self] in
            try? await Task.sleep(for:.milliseconds(controller.bridge.settings.hoverDelay))
            guard let self, !Task.isCancelled, let anchor, anchor.contains(NSEvent.mouseLocation),
                  !controller.visibleOnActiveSpace, button?.isHighlighted != true else { return }
            let pages = await controller.bridge.digests()
            guard !Task.isCancelled, !controller.visibleOnActiveSpace, anchor.contains(NSEvent.mouseLocation) else { return }
            state = PreviewState(pages,settings:controller.bridge.settings)
            present(peek, mode:.menu, below:anchor, size:NSSize(width:334,height:152))
            watch()
        }
    }
    override func mouseExited(with event: NSEvent) { pending?.cancel() }

    func fold() {
        guard let controller, controller.window.isVisible, !folding,
              !controller.bridge.presentingSheet, controller.window.attachedSheet == nil else { return }
        folding = true
        Task { [weak self] in
            guard let self else { return }
            defer { folding = false }
            let frame = controller.window.frame
            await controller.hide()
            guard !controller.window.isVisible else { return }
            let pages = await controller.bridge.digests()
            guard !controller.window.isVisible else { return }
            state = PreviewState(pages,settings:controller.bridge.settings)
            let top = NSRect(x:frame.midX,y:frame.maxY+5,width:0,height:0)
            present(strip,mode:.strip,below:top,size:StripLayout.bounds.size)
            watch()
        }
    }

    func dismiss() {
        pending?.cancel(); monitor?.invalidate(); monitor = nil
        if strip.isVisible, hypot(strip.frame.minX-origin.x,strip.frame.minY-origin.y) > 9 {
            controller?.moveFromStrip(strip.frame)
        }
        strip.orderOut(nil); peek.orderOut(nil)
        strip.contentView = nil; peek.contentView = nil
        gesture = nil; waitForExit = false; inFlightToggles = 0
        state = nil; awaySince = nil; overSince = nil
    }

    private func present(_ panel:ReadingPanel, mode:QuickView.Mode, below rect:NSRect, size:NSSize) {
        guard let state else { return }
        let screen = NSScreen.screens.first { $0.frame.contains(NSPoint(x:rect.midX,y:rect.minY-8)) } ?? NSScreen.main
        guard let area = screen?.visibleFrame else { return }
        let x = min(max(rect.midX-size.width/2,area.minX+6),area.maxX-size.width-6)
        var y = min(rect.minY,area.maxY)-size.height-5
        if mode == .summary && y < area.minY { y = rect.maxY+5 }
        let frame = NSRect(x:x,y:max(y,area.minY+5),width:size.width,height:size.height)
        if mode == .strip { origin = frame.origin }
        panel.setFrame(frame,display:false)
        let view = QuickView(state:state,mode:mode,open:{ [weak self] i in self?.open?(i) },toggleTask:{ [weak self] page, index in
            guard let self, let toggleTask = self.toggleTask else { return }
            self.inFlightToggles += 1
            toggleTask(page, index)
        })
        let host = NSHostingView(rootView:view)
        host.sizingOptions = []
        panel.contentView = host
        let reduced = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        panel.alphaValue = reduced ? 1 : 0
        panel.orderFrontRegardless()
        if mode != .summary {
            controller?.bridge.send(["type": "quickPanel", "mode": mode == .strip ? "strip" : "menu"])
        }
        if !reduced {
            panel.setFrame(frame.offsetBy(dx:0,dy:6),display:false)
            NSAnimationContext.runAnimationGroup { context in
                context.duration = 0.17; context.timingFunction = CAMediaTimingFunction(name:.easeOut)
                panel.animator().setFrame(frame,display:true); panel.animator().alphaValue = 1
            }
        }
    }
    // 只在小窗存在期间追踪指针，跨过图标与小窗的间隙不会立即收起。
    private func watch() {
        monitor?.invalidate()
        let timer = Timer(timeInterval:0.05,repeats:true) { [weak self] _ in
            MainActor.assumeIsolated { self?.updatePointer() }
        }
        monitor = timer; RunLoop.main.add(timer,forMode:.common)
    }
    private func updatePointer() {
        guard gesture == nil else { return }
        let p = NSEvent.mouseLocation
        if waitForExit {
            if strip.frame.contains(p) { return }
            waitForExit = false
        }
        let near = isFolded ? strip.frame.contains(p) : anchor?.contains(p) == true
        if near || (peek.isVisible && peek.frame.contains(p)) {
            awaySince = nil
            if isFolded, controller?.bridge.settings.foldPreview == true, !peek.isVisible,
               NSEvent.pressedMouseButtons == 0 {
                if let overSince, Date().timeIntervalSince(overSince) >= 0.18 {
                    present(peek,mode:.summary,below:strip.frame,size:NSSize(width:310,height:130))
                } else if overSince == nil { overSince = Date() }
            }
        } else {
            overSince = nil
            if let awaySince, Date().timeIntervalSince(awaySince) > 0.16 {
                if isFolded { peek.orderOut(nil) } else { dismiss() }
            } else if awaySince == nil { awaySince = Date() }
        }
    }
}
