import AppKit

enum StatusIcon {
    // 复用应用图标的多分辨率资源，保留圆角底板、奶白笔画和荧光星。
    @MainActor static func make(bundle: Bundle = .main) -> NSImage {
        let iconName = bundle.object(forInfoDictionaryKey: "CFBundleIconFile") as? String
        let icon = iconName.flatMap { bundle.url(forResource: $0, withExtension: nil) }
            .flatMap { NSImage(contentsOf: $0) }
        let image = icon ?? (NSApplication.shared.applicationIconImage.copy() as! NSImage)
        image.size = NSSize(width: 18, height: 18)
        image.isTemplate = false
        image.accessibilityDescription = "Jot"
        return image
    }
}
