import UIKit

/// 原生内核运行时与 GalBox 宿主之间的契约。
///
/// Ren'Py 运行时包（移植方案 Phase R3）需要导出名为 `GalBoxRenPyHost` 的类：
/// ```swift
/// @objc(GalBoxRenPyHost)
/// final class GalBoxRenPyHost: NSObject, RenPyHosting {
///     override init() { super.init() }
///     func makeRenPyViewController(gameDirectory: URL, saveDirectory: URL) throws -> UIViewController { ... }
/// }
/// ```
/// 只要该类被链接进 App，`NativeEngineRegistry.isRenPyLinked` 就会变为 `true`，
/// 播放器会自动把 Ren'Py 作品路由到原生宿主，无需改动宿主代码。
protocol RenPyHosting: AnyObject {
    init()
    func makeRenPyViewController(gameDirectory: URL, saveDirectory: URL) throws -> UIViewController
}

enum NativeEngineRegistry {
    static let renPyHostClassName = "GalBoxRenPyHost"

    static var isRenPyLinked: Bool {
        NSClassFromString(renPyHostClassName) != nil
    }

    static func renPyHost() -> RenPyHosting? {
        guard let type = NSClassFromString(renPyHostClassName) as? RenPyHosting.Type else { return nil }
        return type.init()
    }
}
