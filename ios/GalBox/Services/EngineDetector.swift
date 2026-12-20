import Foundation

/// 与 `lib.js` 完全同构的引擎识别与入口选择逻辑（路径均为作品根目录下的相对路径）。
enum EngineDetector {
    struct Analysis {
        let engineKey: String
        let entry: String?
    }

    private static func lower(_ path: String) -> String {
        path.replacingOccurrences(of: "\\", with: "/").lowercased()
    }

    static func detectEngine(paths: [String]) -> String {
        let lowered = paths.map(lower)
        let bases = Set(lowered.compactMap { $0.split(separator: "/").last.map(String.init) })

        func hasBase(_ name: String) -> Bool { bases.contains(name) }
        func some(_ pattern: String) -> Bool {
            lowered.contains { $0.range(of: pattern, options: .regularExpression) != nil }
        }

        if some("\\.xp3$") { return "krkr" }
        if hasBase("nscript.dat") || hasBase("nscript.___") || some("\\.(nsa|ns2|ns3)$") { return "nscript" }
        if some("(^|/)renpy/") || some("(^|/)game/[^/]+\\.(rpyc?|rpymc?)$") || some("\\.rpa$") { return "renpy" }
        if some("(^|/)js/rmmz_[a-z_]+\\.js$") || hasBase("rmmz_core.js") { return "rpgmz" }
        if some("(^|/)js/rpg_[a-z_]+\\.js$") || hasBase("rpg_core.js") { return "rpgmv" }
        if some("\\.rgss3a$") || hasBase("rgss301.dll") || hasBase("rgss300.dll") { return "rpgmvxace" }
        if some("\\.rgss2a$") || hasBase("rgss202j.dll") || hasBase("rgss200j.dll") { return "rpgmvx" }
        if some("(^|/)tyrano/[^/]+\\.js$") || some("(^|/)data/system/config\\.tjs$") || some("\\.(ks|ks\\.bin)$") { return "tyrano" }
        if some("(^|/)webgal[^/]*/") || some("/webgal[^/]*\\.js$") { return "webgal" }
        if some("\\.swf$") { return "flash" }
        if some("(^|/)build/[^/]+\\.(wasm|data|framework\\.js|loader\\.js)(\\.br|\\.gz)?$") || some("\\.unityweb$") || hasBase("unityloader.js") { return "unityweb" }
        if some("\\.pck$") {
            if some("\\.wasm$") || hasBase("index.html") { return "godotweb" }
            return "godot"
        }
        if hasBase("index.html") || hasBase("index.htm") { return "html5" }
        return "unknown"
    }

    /// 选择最浅、路径最短的 index.html / index.htm，忽略引擎内部目录里的入口页。
    static func findEntry(paths: [String]) -> String? {
        let excluded = "/(tyrano|renpy|engine|js|styles?|static|node_modules)/"
        var best: String?
        var bestScore = Int.max
        for raw in paths {
            let path = raw.replacingOccurrences(of: "\\", with: "/")
            let low = path.lowercased()
            let base = low.split(separator: "/").last.map(String.init) ?? ""
            guard base == "index.html" || base == "index.htm" else { continue }
            if low.range(of: excluded, options: .regularExpression) != nil { continue }
            let depth = low.split(separator: "/").count
            let score = depth * 1000 + path.count
            if score < bestScore {
                bestScore = score
                best = path
            }
        }
        return best
    }

    /// Flash 作品：选出最像主影片的 .swf（浅层优先，index/main/game/start 等命名加权），与 `lib.js` 的 findFlashEntry 一致。
    static func findFlashEntry(paths: [String]) -> String? {
        var best: String?
        var bestScore = Int.max
        for raw in paths {
            let path = raw.replacingOccurrences(of: "\\", with: "/")
            let low = path.lowercased()
            let base = low.split(separator: "/").last.map(String.init) ?? ""
            guard base.hasSuffix(".swf") else { continue }
            if low.range(of: "(^|/)__macosx/", options: .regularExpression) != nil { continue }
            if base.hasPrefix(".") { continue }
            let depth = low.split(separator: "/").count
            let name = String(base.dropLast(4))
            var bonus = 0
            if name.range(of: "^(index|main|game|start|play|movie|home)$", options: .regularExpression) != nil {
                bonus = -4000
            } else if name.range(of: "^(index|main|game|start)", options: .regularExpression) != nil {
                bonus = -1500
            }
            let score = depth * 10_000 + bonus + path.count
            if score < bestScore {
                bestScore = score
                best = path
            }
        }
        return best
    }

    /// 按引擎选择入口：Flash 取 .swf，其余 Web 引擎取最浅的 index.html。
    static func entryFor(engineKey: String, paths: [String]) -> String? {
        engineKey == "flash" ? findFlashEntry(paths: paths) : findEntry(paths: paths)
    }

    static func analyze(paths: [String]) -> Analysis {
        let engine = detectEngine(paths: paths)
        return Analysis(engineKey: engine, entry: entryFor(engineKey: engine, paths: paths))
    }

    static func isJunk(path: String) -> Bool {
        let segments = path.replacingOccurrences(of: "\\", with: "/").split(separator: "/", omittingEmptySubsequences: false).map(String.init)
        guard let base = segments.last, !base.isEmpty else { return true }
        if segments.contains("__MACOSX") { return true }
        if base == ".DS_Store" || base == "Thumbs.db" || base == "desktop.ini" { return true }
        if base.hasPrefix("._") { return true }
        return false
    }

    static func cleanTitle(_ raw: String) -> String {
        var title = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if title.lowercased().hasSuffix(".zip") { title = String(title.dropLast(4)) }
        title = title.replacingOccurrences(of: "_+", with: " ", options: .regularExpression)
        title = title.trimmingCharacters(in: .whitespacesAndNewlines)
        if title.isEmpty { title = "未命名作品" }
        return title.count > 60 ? String(title.prefix(60)) + "…" : title
    }

    private static let genericDirectoryNames: Set<String> = [
        "game", "games", "www", "build", "dist", "app", "data", "file", "files",
        "resource", "resources", "html5", "web", "export", "release", "debug",
        "content", "asset", "assets", "src", "public", "out"
    ]

    /// 导入时的展示名：所有文件都在同一个顶层目录下时优先用目录名（通常才是作品名），
    /// 否则回退到压缩包名；与 `lib.js` 的 titleFrom 保持一致。
    static func titleFrom(sourceName: String, paths: [String]) -> String {
        let list = paths.map { $0.replacingOccurrences(of: "\\", with: "/") }.filter { !$0.isEmpty }
        var top: String?
        var single = !list.isEmpty
        for raw in list {
            var norm = raw
            while norm.hasPrefix("/") { norm.removeFirst() }
            guard let slash = norm.firstIndex(of: "/"), slash != norm.startIndex else {
                single = false
                break
            }
            let seg = String(norm[..<slash])
            if let existing = top {
                if existing != seg { single = false; break }
            } else {
                top = seg
            }
        }
        if single, let top, top.count >= 2, !genericDirectoryNames.contains(top.lowercased()) {
            return cleanTitle(top)
        }
        if !sourceName.isEmpty { return cleanTitle(sourceName) }
        let first = list.first?.split(separator: "/").first.map(String.init) ?? ""
        return cleanTitle(first)
    }

    // MARK: - MIME（与 lib.js 的 MIME 表保持一致）

    private static let mimeTable: [String: String] = [
        "html": "text/html; charset=utf-8", "htm": "text/html; charset=utf-8",
        "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8", "json": "application/json; charset=utf-8",
        "txt": "text/plain; charset=utf-8", "xml": "application/xml; charset=utf-8",
        "svg": "image/svg+xml", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg",
        "gif": "image/gif", "webp": "image/webp", "avif": "image/avif", "bmp": "image/bmp", "ico": "image/x-icon",
        "mp3": "audio/mpeg", "ogg": "audio/ogg", "oga": "audio/ogg", "wav": "audio/wav", "m4a": "audio/mp4",
        "aac": "audio/aac", "flac": "audio/flac", "opus": "audio/ogg",
        "mp4": "video/mp4", "webm": "video/webm", "ogv": "video/ogg", "m4v": "video/mp4", "mov": "video/quicktime",
        "woff": "font/woff", "woff2": "font/woff2", "ttf": "font/ttf", "otf": "font/otf",
        "eot": "application/vnd.ms-fontobject", "wasm": "application/wasm", "map": "application/json",
        "csv": "text/csv; charset=utf-8", "swf": "application/x-shockwave-flash",
    ]

    static func ext(of path: String) -> String {
        let base = path.split(separator: "/").last.map(String.init) ?? path
        guard let dot = base.lastIndex(of: "."), dot != base.startIndex else { return "" }
        return String(base[base.index(after: dot)...]).lowercased()
    }

    static func mimeType(for path: String) -> String {
        if let known = mimeTable[ext(of: path)] { return known }
        return "application/octet-stream"
    }
}
