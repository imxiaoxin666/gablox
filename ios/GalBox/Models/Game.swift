import Foundation

/// 一部已导入（或内置）的作品。字段与 Web 版 IndexedDB 的 `games` 记录对齐并做了本地化精简。
struct Game: Codable, Identifiable, Hashable {
    var id: String
    var title: String
    var engineKey: String
    /// Web 系引擎入口，相对于作品根目录，例如 `index.html`。
    var entry: String?
    var sourceName: String
    var sizeBytes: Int64
    var fileCount: Int
    var importedAt: Date
    var lastPlayedAt: Date?
    /// 累计游玩毫秒数。
    var playtimeMs: Double
    var isDemo: Bool

    var engine: EngineInfo { EngineCatalog.info(engineKey) }

    /// 是否可由内置的 Web 运行时（WKWebView + 本地 HTTP 服务）直接启动。
    var canRunInWebPlayer: Bool {
        EngineCatalog.webRunnableKeys.contains(engineKey) && entry != nil
    }

    /// Ren'Py 作品走原生内核分支（目前仅有方案与接口桩，运行时未链接）。
    var needsRenPyRuntime: Bool { engineKey == "renpy" }
}

enum Format {
    static func bytes(_ value: Int64) -> String {
        let formatter = ByteCountFormatter()
        formatter.countStyle = .file
        formatter.allowedUnits = [.useKB, .useMB, .useGB]
        return formatter.string(fromByteCount: max(0, value))
    }

    static func playtime(_ milliseconds: Double) -> String {
        let totalSeconds = Int(milliseconds / 1000)
        if totalSeconds <= 0 { return "尚未游玩" }
        if totalSeconds < 60 { return "\(totalSeconds) 秒" }
        let minutes = totalSeconds / 60
        if minutes < 60 { return "\(minutes) 分钟" }
        let hours = minutes / 60
        let remain = minutes % 60
        return remain == 0 ? "\(hours) 小时" : "\(hours) 小时 \(remain) 分"
    }

    static func shortPlaytime(_ milliseconds: Double) -> String {
        let minutes = Int(milliseconds / 60000)
        if minutes >= 60 {
            let h = minutes / 60
            let m = minutes % 60
            return m == 0 ? "\(h)时" : "\(h)时\(m)分"
        }
        return "\(max(minutes, 1))分"
    }

    static func relative(_ date: Date?) -> String {
        guard let date else { return "还没有玩过" }
        let formatter = RelativeDateTimeFormatter()
        formatter.unitsStyle = .short
        formatter.locale = Locale(identifier: "zh_CN")
        return formatter.localizedString(for: date, relativeTo: Date())
    }

    static func date(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "zh_CN")
        formatter.dateFormat = "yyyy 年 M 月 d 日"
        return formatter.string(from: date)
    }
}
