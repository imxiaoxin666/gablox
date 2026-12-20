import SwiftUI

enum FeatureFlags {
    /// 上架前在 App Store Connect 创建非消耗型内购项目 `app.galbox.ios.pro` 后改为 true。
    static let iapEnabled = false
}

@main
@MainActor
struct GalBoxApp: App {
    @StateObject private var store = GameStore.shared
    @StateObject private var purchases = PurchaseStore.shared

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(purchases)
                .tint(Theme.accent)
                .task {
                    await purchases.bootstrap()
                }
        }
    }
}

struct RootView: View {
    var body: some View {
        TabView {
            LibraryView()
                .tabItem {
                    Label("游戏库", systemImage: "books.vertical.fill")
                }
            SettingsView()
                .tabItem {
                    Label("设置", systemImage: "gearshape.fill")
                }
        }
    }
}
