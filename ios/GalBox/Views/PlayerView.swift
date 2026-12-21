import SwiftUI

/// 全屏播放器：Web 系作品走 WKWebView + 本机 HTTP 服务，Flash 经内置 Ruffle 运行器播放，NScripter / RealLive / VNDS 经内置 WASM 运行器播放；顶部「游戏库 / 重载」胶囊 2.6 秒自动隐藏。
@MainActor
struct PlayerView: View {
    let game: Game

    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase
    @EnvironmentObject private var store: GameStore

    @State private var url: URL?
    @State private var errorText: String?
    @State private var reloadToken = 0
    @State private var chromeVisible = true
    @State private var hideTask: Task<Void, Never>?
    @State private var playStartedAt: Date?

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if let url {
                WebGameView(
                    url: url,
                    reloadToken: reloadToken,
                    onLoaded: {
                        revealChrome()
                    },
                    onFailed: { message in
                        errorText = message
                    }
                )
                .ignoresSafeArea()
            } else if let errorText {
                errorState(errorText)
            } else {
                loadingState
            }

            if url != nil {
                if chromeVisible {
                    chromeBar
                        .transition(.opacity)
                } else {
                    VStack(spacing: 0) {
                        Color.clear
                            .frame(height: 58)
                            .contentShape(Rectangle())
                            .onTapGesture { revealChrome() }
                        Spacer(minLength: 0)
                    }
                    .ignoresSafeArea()
                }
            }
        }
        .statusBarHidden(true)
        .persistentSystemOverlays(.hidden)
        .task { await prepare() }
        .task {
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 10_000_000_000)
                if Task.isCancelled { break }
                await flushPlaytime()
            }
        }
        .onDisappear {
            hideTask?.cancel()
            flushPlaytime()
        }
        .onChange(of: scenePhase) { phase in
            if phase == .active {
                playStartedAt = Date()
            } else {
                flushPlaytime()
            }
        }
    }

    // MARK: - 状态视图

    private var loadingState: some View {
        VStack(spacing: 14) {
            ProgressView()
                .controlSize(.large)
                .tint(.white)
            Text("正在准备运行环境…")
                .font(.subheadline)
                .foregroundStyle(.white.opacity(0.8))
        }
    }

    private func errorState(_ message: String) -> some View {
        VStack(spacing: 16) {
            Image(systemName: "exclamationmark.triangle.fill")
                .font(.system(size: 38))
                .foregroundStyle(.orange)
            Text("无法开始游玩")
                .font(.title3.weight(.semibold))
                .foregroundStyle(.white)
            Text(message)
                .font(.footnote)
                .foregroundStyle(.white.opacity(0.72))
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 30)
            Button("返回游戏库") {
                dismiss()
            }
            .buttonStyle(.borderedProminent)
            .tint(Theme.accent)
            .padding(.top, 4)
        }
    }

    // MARK: - 悬浮控制条

    private var chromeBar: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                chromePill(icon: "chevron.left", title: "游戏库") {
                    dismiss()
                }
                Spacer(minLength: 0)
                chromePill(icon: "arrow.clockwise", title: nil) {
                    errorText = nil
                    reloadToken += 1
                    revealChrome()
                }
                .accessibilityLabel("重新载入")
            }
            .padding(.horizontal, 12)
            .padding(.top, 6)
            Spacer(minLength: 0)
        }
    }

    private func chromePill(icon: String, title: String?, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Image(systemName: icon)
                    .font(.system(size: 13, weight: .bold))
                if let title {
                    Text(title)
                        .font(.system(size: 13, weight: .semibold))
                }
            }
            .foregroundStyle(.white.opacity(0.95))
            .padding(.horizontal, title == nil ? 11 : 13)
            .frame(height: 36)
            .background(.ultraThinMaterial, in: Capsule())
            .overlay(
                Capsule().strokeBorder(Color.white.opacity(0.14), lineWidth: 1)
            )
            .environment(\.colorScheme, .dark)
        }
        .buttonStyle(.plain)
    }

    private func revealChrome() {
        withAnimation(.easeInOut(duration: 0.2)) { chromeVisible = true }
        hideTask?.cancel()
        hideTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_600_000_000)
            guard !Task.isCancelled else { return }
            withAnimation(.easeInOut(duration: 0.25)) { chromeVisible = false }
        }
    }

    // MARK: - 启动

    private func prepare() async {
        if game.needsRenPyRuntime {
            do {
                let controller = try NativeEngineRouter.makeNativeViewController(
                    for: game,
                    gameDirectory: store.gameDirectory(for: game),
                    saveDirectory: store.saveDirectory(for: game)
                )
                if controller != nil {
                    // Phase R3：Ren'Py 宿主链接后，在这里 present 原生控制器。
                    errorText = RenPyRuntime.notLinkedReason
                    return
                }
            } catch {
                errorText = (error as? LocalizedError)?.errorDescription ?? error.localizedDescription
                return
            }
            errorText = RenPyRuntime.notLinkedReason
            return
        }

        guard game.canRunInWebPlayer, let entry = game.entry else {
            errorText = "「\(game.engine.name)」当前版本还不能运行。可在设置 → 引擎支持清单里查看各引擎的支持进度。"
            return
        }

        do {
            _ = try await LocalGameServer.shared.start()
            let root = store.gameDirectory(for: game)
            let resolved: URL?
            if game.engineKey == "flash" {
                // Flash：入口页换成打包在 App 内的 Ruffle 运行器，.swf 仍由本地服务从作品目录读取
                resolved = LocalGameServer.shared.makeFlashURL(gameID: game.id, root: root, entry: entry)
            } else if let wasmRuntime = Self.wasmRuntime(for: game, root: root) {
                // NScripter / RealLive / VNDS：入口页换成内置 WASM 运行器，文件清单与作品文件由本地服务提供
                resolved = LocalGameServer.shared.makeWasmURL(gameID: game.id, root: root, runtime: wasmRuntime, title: game.title)
            } else {
                resolved = LocalGameServer.shared.makeURL(gameID: game.id, root: root, entry: entry)
            }
            guard let resolved else {
                errorText = "无法生成作品地址，请重试。"
                return
            }
            url = resolved
            errorText = nil
            store.markPlayed(game.id)
            playStartedAt = Date()
            revealChrome()
        } catch {
            errorText = "本地运行环境启动失败：\(error.localizedDescription)"
        }
    }

    /// NScripter / RealLive / VNDS 走内置 WASM 运行器，返回 rlvm / ons / pons / vnds；其余引擎返回 nil。
    private static func wasmRuntime(for game: Game, root: URL) -> String? {
        switch game.engineKey {
        case "reallive": return "rlvm"
        case "vnds": return "vnds"
        case "krkr": return "krkr"
        case "siglus": return "siglus"
        case "renpy": return "renpy"
        case "prototype": return "luca"
        case "nscript":
            // Umineko Project（game.hash + *.file）走 onscripter-ru；Ponscripter（pscript.dat / 0.utf）走 pons；其余 ONScripter
            let fm = FileManager.default
            func hasMarker(_ name: String) -> Bool {
                if fm.fileExists(atPath: root.appendingPathComponent(name).path) { return true }
                if let items = try? fm.contentsOfDirectory(at: root, includingPropertiesForKeys: [.isDirectoryKey]) {
                    for dir in items {
                        guard let vals = try? dir.resourceValues(forKeys: [.isDirectoryKey]), vals.isDirectory == true else { continue }
                        if fm.fileExists(atPath: dir.appendingPathComponent(name).path) { return true }
                    }
                }
                return false
            }
            if hasMarker("game.hash") { return "onsru" }
            return (hasMarker("pscript.dat") || hasMarker("0.utf")) ? "pons" : "ons"
        default:
            return nil
        }
    }

    // MARK: - 游玩时长

    private func flushPlaytime() {
        guard let started = playStartedAt else { return }
        let now = Date()
        playStartedAt = now
        let delta = now.timeIntervalSince(started)
        guard delta > 0.5 else { return }
        store.addPlaytime(gameID: game.id, milliseconds: delta * 1000)
    }
}
