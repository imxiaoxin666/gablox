import Foundation

/// 与 `lib.js` 的引擎目录保持一一对应（52 个，四档状态）。
enum EngineStatus: String, Codable, CaseIterable {
    case ready   // 本版可运行
    case beta    // Web 导出可试
    case next    // 下一批原生内核
    case plan    // 后续规划 / 暂缓

    var title: String {
        switch self {
        case .ready: return "可运行"
        case .beta: return "预览"
        case .next: return "下一批原生内核"
        case .plan: return "规划 / 暂缓"
        }
    }

    var groupTitle: String {
        switch self {
        case .ready: return "已可运行 · Web 运行时"
        case .beta: return "预览 · Web 导出"
        case .next: return "下一批 · 原生内核"
        case .plan: return "规划中 / 暂缓"
        }
    }
}

struct EngineInfo: Identifiable, Hashable {
    let key: String
    let name: String
    let status: EngineStatus
    let note: String?

    var id: String { key }
}

/// 引擎适配配置：与 `lib.js` 的 PROFILES 保持一致。
struct EngineProfile: Hashable {
    enum Runtime: String {
        case web      // 页面 iframe（WASM 作品同属此类）
        case ruffle   // 内置 Ruffle（WASM）运行 .swf
        case native   // 原生内核（待接入）
        case none     // 不支持
    }

    let runtime: Runtime
    /// 需要 SharedArrayBuffer / 跨源隔离（本地服务已统一加 COOP + COEP）。
    let isolated: Bool
    /// 首次加载体积大，加载耗时明显。
    let heavy: Bool
    let tags: [String]
}

enum EngineCatalog {
    /// 当前壳内可直接用 WKWebView + 本地 HTTP 服务运行的作品引擎（Flash 经内置 Ruffle 运行器）。
    static let webRunnableKeys: Set<String> = [
        "html5", "tyrano", "webgal", "monogatari", "rpgmv", "rpgmz", "unityweb", "godotweb", "flash", "renpyweb",
        "nscript", "reallive", "vnds", "krkr", "siglus", "renpy", "prototype"
    ]

    static let profiles: [String: EngineProfile] = [
        "html5": EngineProfile(runtime: .web, isolated: false, heavy: false, tags: ["WebGL / Canvas", "内置 Web 运行时"]),
        "tyrano": EngineProfile(runtime: .web, isolated: false, heavy: false, tags: ["HTML5 系", ".ks 剧本", "entry: index.html"]),
        "webgal": EngineProfile(runtime: .web, isolated: false, heavy: false, tags: ["HTML5 系", "webgal/ 运行时"]),
        "monogatari": EngineProfile(runtime: .web, isolated: false, heavy: false, tags: ["HTML5 系", "monogatari.js", "entry: index.html"]),
        "rpgmv": EngineProfile(runtime: .web, isolated: false, heavy: false, tags: ["需 Web 导出", "IndexedDB 存档"]),
        "rpgmz": EngineProfile(runtime: .web, isolated: false, heavy: false, tags: ["需 Web 导出", "IndexedDB 存档"]),
        "unityweb": EngineProfile(runtime: .web, isolated: true, heavy: true, tags: ["WebGL", "WASM", "跨源隔离", "需 WebGL 导出"]),
        "godotweb": EngineProfile(runtime: .web, isolated: true, heavy: true, tags: ["WASM", "跨源隔离", ".pck 直读"]),
        "flash": EngineProfile(runtime: .ruffle, isolated: false, heavy: false, tags: ["Ruffle 0.8 WASM", "AS1 / AS2", "AS3 部分支持"]),
        "krkr": EngineProfile(runtime: .web, isolated: true, heavy: true, tags: ["Kirikiroid2 WASM", ".xp3 按需读取", "多线程·跨源隔离", "内核约 30 MB", "iOS 16.4+"]),
        "nscript": EngineProfile(runtime: .web, isolated: false, heavy: true, tags: ["OnscripterYuri WASM", "nscript.dat / 0.txt / .nsa", "GBK·Shift-JIS 自动识别", "按需读取文件"]),
        "renpy": EngineProfile(runtime: .web, isolated: false, heavy: true, tags: ["官方 Web 运行时 8.5.3 / 7.8.7", "直接运行原生工程", "按需分块读取 + LRU 缓存", "音频 / 纹理内存回收"]),
        "prototype": EngineProfile(runtime: .web, isolated: false, heavy: false, tags: ["LUCA System WASM", "files/SCRIPT.PAK", "按需读取 .PAK", "无多线程"]),
        "renpyweb": EngineProfile(runtime: .web, isolated: false, heavy: true, tags: ["官方 Web 导出", "WASM", "存档在浏览器"]),
        "reallive": EngineProfile(runtime: .web, isolated: false, heavy: true, tags: ["rlvm WASM 内核", "Gameexe.ini + Seen.txt", "按需读取文件", "IDBFS 存档"]),
        "vnds": EngineProfile(runtime: .web, isolated: false, heavy: false, tags: ["VNDS-LOVE · LÖVE WASM", "info.txt + script.zip", "触屏方向键选择"]),
        "siglus": EngineProfile(runtime: .web, isolated: false, heavy: true, tags: ["siglus_rs WASM", "Scene*.pck + Gameexe", "内核约 16 MB"]),
    ]

    private static let emptyProfile = EngineProfile(runtime: .none, isolated: false, heavy: false, tags: [])

    static func profile(for key: String) -> EngineProfile {
        profiles[key] ?? emptyProfile
    }

    static let engines: [EngineInfo] = [
        EngineInfo(key: "html5", name: "HTML5", status: .ready, note: "自包含网页 / Canvas / WebGL 视觉小说，整目录或 ZIP 导入即可"),
        EngineInfo(key: "tyrano", name: "TyranoScript", status: .ready, note: "HTML5 系引擎，tyrano/ 运行时与 data/scenario/*.ks 随游戏目录自带"),
        EngineInfo(key: "webgal", name: "WebGAL", status: .ready, note: "HTML5 系现代视觉小说引擎，webgal/ 运行时 + game/ 剧本"),
        EngineInfo(key: "monogatari", name: "Monogatari", status: .ready, note: "HTML5 系引擎，按 HTML5 作品运行"),
        EngineInfo(key: "rpgmv", name: "RPG Maker MV", status: .ready, note: "需为 Web 导出（含 www/index.html 与 js/rpg_core.js）；存档写入 IndexedDB"),
        EngineInfo(key: "rpgmz", name: "RPG Maker MZ", status: .ready, note: "HTML5 系，js/rmmz_core.js"),
        EngineInfo(key: "unityweb", name: "Unity（WebGL）", status: .beta, note: "仅 WebGL 导出包（Build/*.wasm|data，兼容 .br/.gz/.unityweb）；性能取决于作品体积"),
        EngineInfo(key: "godotweb", name: "Godot（Web）", status: .beta, note: "仅 Web 导出包（.pck + .wasm）；已开启跨源隔离，兼容多线程导出"),
        EngineInfo(key: "flash", name: "Adobe Flash", status: .ready, note: "内置 Ruffle 0.8（WASM）运行 .swf；AS1/AS2 兼容良好，AS3 部分支持"),
        EngineInfo(key: "krkr", name: "KRKR", status: .ready, note: "内置 Kirikiroid2（WebAssembly）运行 .xp3 作品（data.xp3 等）：按需读取归档、多线程（跨源隔离），含对商业作品常用插件 DLL 的重实现；内核约 30 MB，iOS 16.4+"),
        EngineInfo(key: "nscript", name: "NScripter（ONScripter）", status: .ready, note: "内置 OnscripterYuri（WASM）运行 nscript.dat / 0.txt / .nsa 游戏，GBK 与 Shift-JIS 脚本自动识别"),
        EngineInfo(key: "renpy", name: "Ren'Py", status: .ready, note: "内置官方 Ren'Py Web 运行时（8.5.3 / 7.8.7，WASM），直接运行原生 Ren'Py 作品目录（game/*.rpyc、.rpa，兼容 6.99–8.x）；按需分块读取 + 音频 / 纹理内存回收，适配 iPhone；Live2D 不支持"),
        EngineInfo(key: "renpyweb", name: "Ren'Py（Web 导出）", status: .beta, note: "官方 Web（WASM）导出包：含 index.html 与 renpy.wasm / renpy.data / game.zip，按静态站点直接运行；未做 Web 导出的原生 Ren'Py 工程走内置 Ren'Py 运行时（renpy）"),
        EngineInfo(key: "reallive", name: "RealLive", status: .beta, note: "内置 rlvm（WASM）运行 Gameexe.ini + Seen.txt 的 RealLive 作品（Kanon / Air / Clannad / Little Busters 等，兼容性受 rlvm 限制）"),
        EngineInfo(key: "avg32", name: "AVG32", status: .plan, note: nil),
        EngineInfo(key: "uk2", name: "UK2", status: .plan, note: nil),
        EngineInfo(key: "siglus", name: "SiglusEngine", status: .beta, note: "内置 siglus_rs（Rust→WASM）运行 Scene*.pck + Gameexe 的 SiglusEngine 作品（Little Busters! / Rewrite+ / Summer Pockets 等）；兼容性仍在完善，内核约 16 MB"),
        EngineInfo(key: "prototype", name: "PROTOTYPE（LUCA System）", status: .beta, note: "内置 LUCA System 运行时（Rust→WASM）：直接运行 Prototype 的 LUCA 作品（含 files/SCRIPT.PAK，如 Little Busters! English Edition）；按需读取 .PAK 区段，无多线程"),
        EngineInfo(key: "qlie", name: "QLIE", status: .plan, note: nil),
        EngineInfo(key: "entis", name: "EntisGLS", status: .plan, note: nil),
        EngineInfo(key: "softpal", name: "SoftPAL", status: .plan, note: nil),
        EngineInfo(key: "yuris", name: "YU-RIS", status: .plan, note: nil),
        EngineInfo(key: "leaf", name: "Leaf", status: .plan, note: nil),
        EngineInfo(key: "n2", name: "N2System", status: .plan, note: nil),
        EngineInfo(key: "cat", name: "CatSystem2", status: .plan, note: nil),
        EngineInfo(key: "artemis", name: "Artemis", status: .plan, note: nil),
        EngineInfo(key: "ai6win", name: "ai6win", status: .plan, note: nil),
        EngineInfo(key: "snnn", name: "SystemNNN", status: .plan, note: nil),
        EngineInfo(key: "pymo", name: "PyMO", status: .plan, note: nil),
        EngineInfo(key: "pixel", name: "Pixel Game Maker MV", status: .plan, note: nil),
        EngineInfo(key: "vnds", name: "VNDS", status: .beta, note: "内置 VNDS-LOVE（LÖVE WASM）运行 info.txt + script.zip 的 VNDS 移植作品；进入后点作品封面开始，用方向键 + 确定选择"),
        EngineInfo(key: "unity", name: "Unity（原生包）", status: .plan, note: "原生 il2cpp 包无法通用兼容，仅 WebGL 导出可运行"),
        EngineInfo(key: "aiswin", name: "AISWIN", status: .plan, note: nil),
        EngineInfo(key: "mages", name: "MAGES.", status: .plan, note: nil),
        EngineInfo(key: "will", name: "WILL / AdvHD", status: .plan, note: nil),
        EngineInfo(key: "hsp3", name: "HSP3", status: .plan, note: nil),
        EngineInfo(key: "ikura", name: "Ikura GDL", status: .plan, note: nil),
        EngineInfo(key: "majiro", name: "Majiro", status: .plan, note: nil),
        EngineInfo(key: "diesel", name: "Diesel", status: .plan, note: nil),
        EngineInfo(key: "shiina", name: "ShiinaRio", status: .plan, note: nil),
        EngineInfo(key: "musica", name: "Musica", status: .plan, note: nil),
        EngineInfo(key: "cmvs", name: "CMVS / CVNS", status: .plan, note: nil),
        EngineInfo(key: "fvp", name: "FVP", status: .plan, note: nil),
        EngineInfo(key: "godot", name: "Godot（原生包）", status: .plan, note: "仅 Web 导出包可运行"),
        EngineInfo(key: "bgi", name: "BGI / Ethornell", status: .plan, note: nil),
        EngineInfo(key: "rscript", name: "RScript", status: .plan, note: nil),
        EngineInfo(key: "rpgmvx", name: "RPG Maker VX", status: .plan, note: "RGSS2 脚本运行时，非 Web 技术栈"),
        EngineInfo(key: "rpgmvxace", name: "RPG Maker VX Ace", status: .plan, note: "RGSS3 脚本运行时，非 Web 技术栈"),
        EngineInfo(key: "alice4", name: "AliceSystem4", status: .plan, note: nil),
        EngineInfo(key: "alice35", name: "AliceSystem3.5", status: .plan, note: nil),
        EngineInfo(key: "alice3", name: "AliceSystem3", status: .plan, note: nil),
        EngineInfo(key: "unknown", name: "未识别", status: .plan, note: "没有找到已知引擎特征文件，也没有可用的 index.html"),
    ]

    private static let map: [String: EngineInfo] = Dictionary(uniqueKeysWithValues: engines.map { ($0.key, $0) })

    static func info(_ key: String) -> EngineInfo {
        map[key] ?? map["unknown"]!
    }

    static func grouped() -> [(status: EngineStatus, items: [EngineInfo])] {
        EngineStatus.allCases.map { status in
            (status, engines.filter { $0.status == status })
        }
    }

    /// 引擎徽标缩写：优先取 ASCII 字母数字前两位，中文名取前两个字符。
    static func abbr(_ name: String) -> String {
        let ascii = name.filter { $0.isASCII && ($0.isLetter || $0.isNumber) }
        if ascii.count >= 2 { return String(ascii.prefix(2)).uppercased() }
        return String(name.prefix(2))
    }
}
