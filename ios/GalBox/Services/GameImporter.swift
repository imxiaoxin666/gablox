import Foundation
import ZIPFoundation

/// 一次导入在临时目录中的暂存结果。
struct StagedImport: Sendable {
    let workDir: URL
    let contentRoot: URL
    let titleHint: String
    let sourceName: String
}

enum GameImportError: LocalizedError {
    case badZip(String)
    case emptyArchive
    case emptyGame
    case io(String)

    var errorDescription: String? {
        switch self {
        case .badZip(let detail): return detail
        case .emptyArchive: return "压缩包里没有可用的文件。"
        case .emptyGame: return "没有找到可导入的游戏文件。"
        case .io(let detail): return detail
        }
    }
}

/// 线程安全的进度上报器：把后台解压/复制的进度投递回主线程。
final class ImportReporter: @unchecked Sendable {
    private let lock = NSLock()
    private var lastFraction = -1.0
    private let handler: (Double, String) -> Void

    init(_ handler: @escaping (Double, String) -> Void) {
        self.handler = handler
    }

    func update(_ fraction: Double, _ message: String, force: Bool = false) {
        let clamped = max(0, min(1, fraction))
        lock.lock()
        if !force && clamped - lastFraction < 0.01 && clamped < 1 {
            lock.unlock()
            return
        }
        lastFraction = clamped
        lock.unlock()
        let handler = self.handler
        DispatchQueue.main.async {
            handler(clamped, message)
        }
    }
}

/// ZIP 解压与文件夹复制。耗时操作都在后台线程执行，不阻塞 UI。
enum GameImporter {
    // MARK: - ZIP

    static func extractZip(url: URL, reporter: ImportReporter) throws -> StagedImport {
        let fm = FileManager.default
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }

        let workDir = fm.temporaryDirectory.appendingPathComponent("galbox-import-\(UUID().uuidString)", isDirectory: true)
        let content = workDir.appendingPathComponent("content", isDirectory: true)
        do {
            try fm.createDirectory(at: content, withIntermediateDirectories: true)
        } catch {
            throw GameImportError.io("无法创建临时目录：\(error.localizedDescription)")
        }

        do {
            let archive: Archive
            do {
                archive = try Archive(url: url, accessMode: .read)
            } catch {
                throw GameImportError.badZip("无法读取压缩包「\(url.lastPathComponent)」：文件可能已损坏、是分卷压缩，或不是标准 ZIP。")
            }

            var entries: [Entry] = []
            for entry in archive { entries.append(entry) }
            guard !entries.isEmpty else { throw GameImportError.emptyArchive }

            let total = max(UInt64(1), entries.reduce(UInt64(0)) { $0 + max($1.uncompressedSize, 1) })
            var done: UInt64 = 0
            var extracted = 0
            var cleanPaths: [String] = []
            reporter.update(0.02, "正在解压「\(url.lastPathComponent)」…", force: true)

            for entry in entries {
                let rawPath = entry.path.replacingOccurrences(of: "\\", with: "/")

                guard entry.type != .directory, !rawPath.hasSuffix("/"), entry.type != .symlink else { continue }
                guard !EngineDetector.isJunk(path: rawPath) else { continue }

                let parts = rawPath.split(separator: "/", omittingEmptySubsequences: false)
                    .map(String.init)
                    .filter { !$0.isEmpty && $0 != "." }
                // 拒绝绝对路径与路径穿越（zip slip）。
                guard !rawPath.hasPrefix("/"), !parts.isEmpty, !parts.contains("..") else { continue }

                let rel = parts.joined(separator: "/")
                cleanPaths.append(rel)
                let dest = content.appendingPathComponent(rel).standardizedFileURL
                guard dest.path.hasPrefix(content.standardizedFileURL.path + "/") else { continue }

                do {
                    try fm.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true)
                    if fm.fileExists(atPath: dest.path) { try? fm.removeItem(at: dest) }
                    _ = try archive.extract(entry, to: dest)
                    extracted += 1
                } catch {
                    throw GameImportError.badZip("解压「\(rel)」失败：可能带密码或使用了不支持的压缩方式（\(error.localizedDescription)）。")
                }

                done += max(entry.uncompressedSize, 1)
                if extracted % 4 == 0 || done >= total {
                    let fraction = 0.02 + 0.88 * Double(done) / Double(total)
                    reporter.update(fraction, "已解压 \(extracted) 个文件 · \(Format.bytes(Int64(clamping: done))) / \(Format.bytes(Int64(clamping: total)))")
                }
            }
            guard extracted > 0 else { throw GameImportError.emptyArchive }

            reporter.update(0.93, "正在分析目录结构…", force: true)
            let contentRoot = resolveContentRoot(in: content)
            let title = EngineDetector.titleFrom(sourceName: url.lastPathComponent, paths: cleanPaths)
            return StagedImport(workDir: workDir, contentRoot: contentRoot, titleHint: title, sourceName: url.lastPathComponent)
        } catch {
            try? fm.removeItem(at: workDir)
            throw error
        }
    }

    // MARK: - 文件夹

    static func copyFolder(url: URL, reporter: ImportReporter) throws -> StagedImport {
        let fm = FileManager.default
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }

        let workDir = fm.temporaryDirectory.appendingPathComponent("galbox-import-\(UUID().uuidString)", isDirectory: true)
        let folderName = url.lastPathComponent.isEmpty ? "作品" : url.lastPathComponent
        let dest = workDir.appendingPathComponent("content", isDirectory: true).appendingPathComponent(folderName, isDirectory: true)

        do {
            try fm.createDirectory(at: dest, withIntermediateDirectories: true)

            let keys: Set<URLResourceKey> = [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey]
            guard let enumerator = fm.enumerator(at: url, includingPropertiesForKeys: Array(keys), options: [], errorHandler: { _, _ in true }) else {
                throw GameImportError.io("无法读取所选文件夹，请确认它仍在「文件」App 中。")
            }

            let basePath = url.standardizedFileURL.path
            var plan: [(src: URL, rel: String, size: Int64)] = []
            var total: Int64 = 0

            for case let item as URL in enumerator {
                let values = try? item.resourceValues(forKeys: keys)
                if values?.isSymbolicLink == true { continue }
                guard values?.isRegularFile == true else { continue }
                let full = item.standardizedFileURL.path
                guard full.hasPrefix(basePath + "/") else { continue }
                let rel = String(full.dropFirst(basePath.count + 1))
                if EngineDetector.isJunk(path: rel) { continue }
                let size = Int64(values?.fileSize ?? 0)
                plan.append((item, rel, size))
                total += size
            }
            guard !plan.isEmpty else { throw GameImportError.emptyGame }

            reporter.update(0.02, "正在复制「\(folderName)」…", force: true)
            var done: Int64 = 0
            for item in plan {
                let out = dest.appendingPathComponent(item.rel)
                try fm.createDirectory(at: out.deletingLastPathComponent(), withIntermediateDirectories: true)
                try fm.copyItem(at: item.src, to: out)
                done += item.size
                let fraction = 0.02 + 0.9 * Double(done) / Double(max(total, 1))
                reporter.update(fraction, "已复制 \(Format.bytes(done)) / \(Format.bytes(total))")
            }

            reporter.update(0.93, "正在分析目录结构…", force: true)
            let contentRoot = resolveContentRoot(in: workDir.appendingPathComponent("content", isDirectory: true))
            let title = EngineDetector.cleanTitle(contentRoot.lastPathComponent)
            return StagedImport(workDir: workDir, contentRoot: contentRoot, titleHint: title, sourceName: folderName)
        } catch {
            try? fm.removeItem(at: workDir)
            throw error
        }
    }

    // MARK: - 辅助

    /// 作品若被一层根目录包住（ZIP 常见），把根目录当作作品根；否则使用 content 本身。
    private static func resolveContentRoot(in content: URL) -> URL {
        let fm = FileManager.default
        let items = (try? fm.contentsOfDirectory(at: content, includingPropertiesForKeys: [.isDirectoryKey], options: [])) ?? []
        let meaningful = items.filter { !EngineDetector.isJunk(path: $0.lastPathComponent) }
        if meaningful.count == 1, let only = meaningful.first,
           (try? only.resourceValues(forKeys: [.isDirectoryKey]))?.isDirectory == true {
            return only
        }
        return content
    }

    /// 枚举目录下所有普通文件（已剔除系统垃圾文件），返回相对于 root 的路径。
    static func relativeFilePaths(under root: URL) -> [String] {
        let fm = FileManager.default
        let basePath = root.standardizedFileURL.path
        guard let enumerator = fm.enumerator(at: root, includingPropertiesForKeys: [.isRegularFileKey], options: [], errorHandler: { _, _ in true }) else {
            return []
        }
        var out: [String] = []
        for case let item as URL in enumerator {
            guard (try? item.resourceValues(forKeys: [.isRegularFileKey]))?.isRegularFile == true else { continue }
            let path = item.standardizedFileURL.path
            guard path.hasPrefix(basePath + "/") else { continue }
            let rel = String(path.dropFirst(basePath.count + 1))
            if EngineDetector.isJunk(path: rel) { continue }
            out.append(rel)
        }
        return out
    }

    static func stats(at root: URL) -> (bytes: Int64, count: Int) {
        let paths = relativeFilePaths(under: root)
        var total: Int64 = 0
        for rel in paths {
            let values = try? root.appendingPathComponent(rel).resourceValues(forKeys: [.fileSizeKey])
            total += Int64(values?.fileSize ?? 0)
        }
        return (total, paths.count)
    }
}
