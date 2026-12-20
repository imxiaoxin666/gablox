import UIKit

enum RenPyLaunchError: LocalizedError {
    case runtimeNotLinked
    case launchFailed(String)

    var errorDescription: String? {
        switch self {
        case .runtimeNotLinked:
            return RenPyRuntime.notLinkedReason
        case .launchFailed(let detail):
            return "Ren'Py 启动失败：\(detail)"
        }
    }
}

/// Ren'Py 原生内核的接入点（当前阶段：方案与接口已就绪，运行时尚未链接）。
/// 启动参数、存档隔离与版本策略见 `docs/renpy-native-port.md`。
enum RenPyRuntime {
    static var isLinked: Bool { NativeEngineRegistry.isRenPyLinked }

    static let notLinkedReason = "Ren'Py 原生内核的移植方案与宿主接口已就绪（docs/renpy-native-port.md），但 renios 运行时需要在 macOS + Xcode 上构建并链接进本工程。当前版本暂不能运行 Ren'Py 作品。"

    static func makeViewController(for game: Game, gameDirectory: URL, saveDirectory: URL) throws -> UIViewController {
        guard let host = NativeEngineRegistry.renPyHost() else {
            throw RenPyLaunchError.runtimeNotLinked
        }
        do {
            return try host.makeRenPyViewController(gameDirectory: gameDirectory, saveDirectory: saveDirectory)
        } catch {
            throw RenPyLaunchError.launchFailed(error.localizedDescription)
        }
    }
}

enum NativeEngineRouter {
    /// 为需要原生内核的作品创建控制器；Web 系作品返回 nil（由 Web 播放器处理）。
    static func makeNativeViewController(for game: Game, gameDirectory: URL, saveDirectory: URL) throws -> UIViewController? {
        guard game.needsRenPyRuntime else { return nil }
        return try RenPyRuntime.makeViewController(game: game, gameDirectory: gameDirectory, saveDirectory: saveDirectory)
    }
}
