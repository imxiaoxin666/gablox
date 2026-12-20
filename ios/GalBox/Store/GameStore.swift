import Foundation

enum ImportSource: Sendable {
    case zip(URL)
    case folder(URL)
}

/// 引擎已识别但本版还不能运行（原生内核尚未接入，或暂不支持）。
struct EngineBlockedError: LocalizedError {
    let engineKey: String

    var engine: EngineInfo { EngineCatalog.info(engineKey) }

    var errorDescription: String? {
        "「\(engine.name)」当前版本还不能运行。"
    }
}

/// 作品库：负责元数据（games.json）、作品目录、存档目录与导入安装。
@MainActor
final class GameStore: ObservableObject {
    static let shared = GameStore()
    static let demoID = "demo"

    @Published private(set) var games: [Game] = []

    let rootDirectory: URL
    let gamesDirectory: URL
    let savesDirectory: URL
    let inboxDirectory: URL

    private let registryURL: URL
    private let fm = FileManager.default
    private let defaults = UserDefaults.standard

    private init() {
        let appSupport = (try? fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)) ?? fm.temporaryDirectory
        let root = appSupport.appendingPathComponent("GalBox", isDirectory: true)
        rootDirectory = root
        gamesDirectory = root.appendingPathComponent("Games", isDirectory: true)
        savesDirectory = root.appendingPathComponent("Saves", isDirectory: true)
        registryURL = root.appendingPathComponent("games.json")

        let documents = (try? fm.url(for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: true)) ?? fm.temporaryDirectory
        inboxDirectory = documents.appendingPathComponent("Inbox", isDirectory: true)

        try? fm.createDirectory(at: gamesDirectory, withIntermediateDirectories: true)
        try? fm.createDirectory(at: savesDirectory, withIntermediateDirectories: true)
        try? fm.createDirectory(at: inboxDirectory, withIntermediateDirectories: true)

        load()
        seedDemoIfNeeded()
    }

    // MARK: - 查询

    func game(withID id: String) -> Game? {
        games.first(where: { $0.id == id })
    }

    func gameDirectory(forID id: String) -> URL {
        gamesDirectory.appendingPathComponent(id, isDirectory: true)
    }

    func gameDirectory(for game: Game) -> URL {
        gameDirectory(forID: game.id)
    }

    /// 每部作品独立的存档目录（Ren'Py 内核通过 `--savedir` 使用；Web 系作品的 localStorage 按 origin 天然隔离）。
    func saveDirectory(for game: Game) -> URL {
        let dir = savesDirectory.appendingPathComponent(game.id, isDirectory: true)
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    var totalSizeBytes: Int64 {
        games.reduce(Int64(0)) { $0 + $1.sizeBytes }
    }

    var runnableEngineCount: Int {
        EngineCatalog.engines.filter { EngineCatalog.webRunnableKeys.contains($0.key) }.count
    }

    // MARK: - 持久化

    private func load() {
        guard let data = try? Data(contentsOf: registryURL) else {
            games = []
            return
        }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        games = ((try? decoder.decode([Game].self, from: data)) ?? []).sorted(by: Self.sort)
    }

    private func save() {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(games) else { return }
        try? fm.createDirectory(at: registryURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? data.write(to: registryURL, options: .atomic)
    }

    private static func sort(_ a: Game, _ b: Game) -> Bool {
        let aTime = a.lastPlayedAt ?? a.importedAt
        let bTime = b.lastPlayedAt ?? b.importedAt
        if aTime != bTime { return aTime > bTime }
        return a.importedAt > b.importedAt
    }

    private func upsert(_ game: Game) {
        if let index = games.firstIndex(where: { $0.id == game.id }) {
            games[index] = game
        } else {
            games.append(game)
        }
        games.sort(by: Self.sort)
        save()
    }

    // MARK: - 示例作品

    private func seedDemoIfNeeded() {
        if defaults.bool(forKey: "galbox.seededDemo") { return }
        defaults.set(true, forKey: "galbox.seededDemo")
        try? restoreDemo()
    }

    /// 从 App 包内的 `demo-game/` 复制出示例作品（用户删除后可在设置里恢复）。
    func restoreDemo() throws {
        guard !games.contains(where: { $0.isDemo }) else { return }
        guard let source = Bundle.main.url(forResource: "demo-game", withExtension: nil) else {
            throw GameImportError.io("找不到内置示例资源，请重新安装应用。")
        }
        let dest = gameDirectory(forID: Self.demoID)
        if fm.fileExists(atPath: dest.path) { try? fm.removeItem(at: dest) }
        try fm.createDirectory(at: gamesDirectory, withIntermediateDirectories: true)
        do {
            try fm.copyItem(at: source, to: dest)
        } catch {
            throw GameImportError.io("复制示例作品失败：\(error.localizedDescription)")
        }
        let stats = GameImporter.stats(at: dest)
        let game = Game(
            id: Self.demoID,
            title: "星灯 · 夏夜的小小停电",
            engineKey: "html5",
            entry: "index.html",
            sourceName: "内置示例",
            sizeBytes: stats.bytes,
            fileCount: stats.count,
            importedAt: Date(),
            lastPlayedAt: nil,
            playtimeMs: 0,
            isDemo: true
        )
        upsert(game)
    }

    // MARK: - 游玩记录

    func markPlayed(_ gameID: String) {
        guard let index = games.firstIndex(where: { $0.id == gameID }) else { return }
        games[index].lastPlayedAt = Date()
        games.sort(by: Self.sort)
        save()
    }

    func addPlaytime(gameID: String, milliseconds: Double) {
        guard milliseconds > 0, let index = games.firstIndex(where: { $0.id == gameID }) else { return }
        games[index].playtimeMs += milliseconds
        games[index].lastPlayedAt = Date()
        save()
    }

    // MARK: - 删除

    func delete(_ game: Game) {
        try? fm.removeItem(at: gameDirectory(for: game))
        try? fm.removeItem(at: savesDirectory.appendingPathComponent(game.id, isDirectory: true))
        games.removeAll(where: { $0.id == game.id })
        save()
    }

    // MARK: - 导入

    /// 导入一部作品：后台解压/复制 → 主线程识别引擎并安装到作品库。
    /// 引擎未接入时抛出 `EngineBlockedError`，不占用存储。
    func importGame(from source: ImportSource, reporter: ImportReporter) async throws -> Game {
        let staged = try await Task.detached(priority: .userInitiated) { () -> StagedImport in
            switch source {
            case .zip(let url):
                return try GameImporter.extractZip(url: url, reporter: reporter)
            case .folder(let url):
                return try GameImporter.copyFolder(url: url, reporter: reporter)
            }
        }.value

        do {
            return try finishImport(staged)
        } catch {
            try? fm.removeItem(at: staged.workDir)
            throw error
        }
    }

    private func finishImport(_ staged: StagedImport) throws -> Game {
        let paths = GameImporter.relativeFilePaths(under: staged.contentRoot)
        guard !paths.isEmpty else { throw GameImportError.emptyGame }

        let analysis = EngineDetector.analyze(paths: paths)
        guard EngineCatalog.webRunnableKeys.contains(analysis.engineKey), let entry = analysis.entry else {
            throw EngineBlockedError(engineKey: analysis.engineKey)
        }

        let id = "g" + String(Int(Date().timeIntervalSince1970 * 1000), radix: 36) + String(UUID().uuidString.prefix(4)).lowercased()
        let dest = gameDirectory(forID: id)
        try fm.createDirectory(at: gamesDirectory, withIntermediateDirectories: true)
        do {
            try fm.moveItem(at: staged.contentRoot, to: dest)
        } catch {
            throw GameImportError.io("写入作品文件失败：\(error.localizedDescription)")
        }
        if fm.fileExists(atPath: staged.workDir.path) {
            try? fm.removeItem(at: staged.workDir)
        }

        let stats = GameImporter.stats(at: dest)
        let game = Game(
            id: id,
            title: EngineDetector.cleanTitle(staged.titleHint),
            engineKey: analysis.engineKey,
            entry: entry,
            sourceName: staged.sourceName,
            sizeBytes: stats.bytes,
            fileCount: stats.count,
            importedAt: Date(),
            lastPlayedAt: nil,
            playtimeMs: 0,
            isDemo: false
        )
        upsert(game)
        return game
    }
}
