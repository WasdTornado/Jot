import SwiftUI
import WidgetKit
import AppIntents

struct JotPage: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "便签"
    static let defaultQuery = PageQuery()
    let id: String
    let name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title:"\(name)") }
}
struct PageQuery: EntityQuery {
    func suggestedEntities() async throws -> [JotPage] {
        let pages = WidgetSnapshot.read()?.pages ?? []
        return PageDigest.ids.enumerated().map { i,id in
            JotPage(id:id,name:pages.first(where: { $0.id == id })?.name ?? PageDigest.names[i])
        }
    }
    func entities(for identifiers:[String]) async throws -> [JotPage] {
        try await suggestedEntities().filter { identifiers.contains($0.id) }
    }
}
struct ChooseJotPage: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "选择便签"
    @Parameter(title:"便签") var page: JotPage?
    @Parameter(title:"隐藏正文和待办",default:false) var hideContent: Bool
}
struct Entry: TimelineEntry {
    let date = Date()
    let page: PageDigest
    let token: UUID?
    var taskToken: UUID? = nil
    let skin: String
    func link(_ action:String) -> URL? {
        guard let token = action == "open" ? token : taskToken else { return nil }
        return URL(string:"\(WidgetSnapshot.scheme)://\(page.id)/\(token.uuidString)/\(action)")
    }
}
struct Provider: AppIntentTimelineProvider {
    func placeholder(in context:Context) -> Entry {
        Entry(page:PageDigest(id:"page-1",name:"日常",lines:["周六去海边"],tasks:[.init(index:0,text:"给相机充电",done:false)],remaining:1),token:nil,skin:"sea")
    }
    private func entry(_ config:ChooseJotPage) -> Entry {
        guard let cache = WidgetSnapshot.read(), var page = cache.pages.first(where: { $0.id == (config.page?.id ?? "page-1") }) else {
            return Entry(page:PageDigest(id:"page-1",name:"Jot",lines:["在随记设置中开启小组件"]),token:nil,skin:"default")
        }
        if config.hideContent { page.hidden = true; page.lines = []; page.tasks = [] }
        return Entry(page:page,token:cache.token,taskToken:cache.taskToken(for:page.id),skin:cache.skin)
    }
    func snapshot(for configuration:ChooseJotPage, in context:Context) async -> Entry {
        context.isPreview ? placeholder(in:context) : entry(configuration)
    }
    func timeline(for configuration:ChooseJotPage, in context:Context) async -> Timeline<Entry> {
        Timeline(entries:[entry(configuration)],policy:.after(Date().addingTimeInterval(1800)))
    }
}
struct PageView: View {
    let entry: Entry
    @Environment(\.widgetFamily) var family
    @Environment(\.colorScheme) var scheme
    var page: PageDigest { entry.page }
    var small: Bool { family == .systemSmall }
    var large: Bool { family == .systemLarge }
    var body: some View {
        VStack(alignment:.leading,spacing:large ? 10 : 6) {
            HStack {
                let color = PageDigest.colors[PageDigest.ids.firstIndex(of:page.id) ?? 2]
                Circle().fill(Color(red:Double(color >> 16)/255,green:Double(color >> 8 & 255)/255,blue:Double(color & 255)/255)).frame(width:9,height:9)
                Text(page.name).bold().lineLimit(1)
                Spacer()
                Text("\(page.remaining) 项待办").fixedSize()
            }.font(.caption)
            Text(page.title).lineLimit(2).font(.headline).privacySensitive()
            if large || page.tasks.isEmpty {
                Text(page.lines.dropFirst().joined(separator:"\n")).lineLimit(large ? 4 : 2).privacySensitive()
            }
            ForEach(page.tasks.prefix(large ? 5 : 3),id:\.index) { task in
                HStack(spacing:6) {
                    if let url = entry.link(String(task.index)) {
                        Link(destination:url) {
                            Image(systemName:task.done ? "checkmark.square.fill" : "square")
                                .frame(width:18,height:18).accessibilityLabel(task.done ? "取消完成" : "标记完成")
                        }
                    }
                    Text(task.text).lineLimit(1).strikethrough(task.done).opacity(task.done ? 0.62 : 1).privacySensitive()
                }.font(small ? .caption : .body)
            }
            Spacer(minLength:0)
        }
        .widgetURL(entry.link("open"))
        .containerBackground(for:.widget) {
            Color(nsColor:.windowBackgroundColor)
            if let url = Bundle.main.url(forResource:entry.skin,withExtension:"webp"), let image = NSImage(contentsOf:url) {
                GeometryReader { frame in
                    Image(nsImage:image).resizable().scaledToFill()
                        .frame(width:frame.size.width,height:frame.size.height,alignment:.bottomTrailing)
                        .clipped().opacity(scheme == .dark || entry.skin == "moon" ? 0.28 : 0.86)
                        .mask(LinearGradient(colors:[.clear,.black.opacity(0.15),.black],startPoint:.leading,endPoint:.bottomTrailing))
                }
            }
        }
    }
}
@main struct JotWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind:WidgetSnapshot.kind,intent:ChooseJotPage.self,provider:Provider()) { entry in
            PageView(entry:entry)
        }
        .configurationDisplayName("Jot 随记").description("在桌面查看一页便签，点方框勾选待办。")
        .supportedFamilies([.systemSmall,.systemMedium,.systemLarge])
    }
}
