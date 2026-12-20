import SwiftUI
import UniformTypeIdentifiers

@MainActor
struct LibraryView: View {
    @EnvironmentObject private var store: GameStore

    @State private var sheet: ActiveSheet?
    @State private var playing: Game?
    @State private var showImportMenu = false
    @State private var showZipPicker = false
    @State private var showFolderPicker = false
    @State private var progress: ImportProgressState?
    @State private var alertMessage: String?
    @State private var toast: String?
    @State private var toastTask: Task<Void, Never>?

    private enum ActiveSheet: Identifiable {
        case detail(Game)
        case blocked(EngineInfo)

        var id: String {
            switch self {
            case .detail(let game): return "detail-\(game.id)"
            case .blocked(let info): return "blocked-\(info.key)"
            }
        }
    }

    private enum PickKind { case zip, folder }

    private let columns = [
        GridItem(.flexible(), spacing: 12),
        GridItem(.flexible(), spacing: 12),
    ]

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()

            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header
                    if let resume = store.games.first(where: { $0.lastPlayedAt != nil }) {
                        resumeCard(resume)
                    }
                    librarySection
                    footerNote
                }
                .padding(.horizontal, 18)
                .padding(.top, 10)
                .padding(.bottom, 30)
            }

            if let progress {
                ImportOverlay(progress: progress)
            }

            if let toast {
                VStack {
                    Spacer()
                    Text(toast)
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 10)
                        .background(Color.black.opacity(0.82), in: Capsule())
                        .padding(.bottom, 22)
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
                .allowsHitTesting(false)
            }
        }
        .confirmationDialog("导入作品", isPresented: $showImportMenu, titleVisibility: .visible) {
            Button("选择 ZIP 压缩包") { showZipPicker = true }
            Button("选择文件夹") { showFolderPicker = true }
            Button("取消", role: .cancel) {}
        } message: {
            Text("只导入你合法拥有的作品；文件只保存在本机，不会上传。")
        }
        .fileImporter(isPresented: $showZipPicker, allowedContentTypes: [.zip], allowsMultipleSelection: false) { result in
            handlePick(result, kind: .zip)
        }
        .fileImporter(isPresented: $showFolderPicker, allowedContentTypes: [.folder], allowsMultipleSelection: false) { result in
            handlePick(result, kind: .folder)
        }
        .sheet(item: $sheet) { active in
            switch active {
            case .detail(let game):
                GameDetailSheet(initial: game) { toPlay in
                    sheet = nil
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) {
                        playing = toPlay
                    }
                }
            case .blocked(let info):
                BlockedEngineSheet(info: info)
            }
        }
        .fullScreenCover(item: $playing) { game in
            PlayerView(game: game)
        }
        .alert("导入没有完成", isPresented: Binding(get: { alertMessage != nil }, set: { if !$0 { alertMessage = nil } })) {
            Button("知道了", role: .cancel) { alertMessage = nil }
        } message: {
            Text(alertMessage ?? "")
        }
    }

    // MARK: - 头部

    private var header: some View {
        HStack(alignment: .center, spacing: 10) {
            VStack(alignment: .leading, spacing: 3) {
                Text("GALBOX")
                    .font(.system(size: 11, weight: .heavy))
                    .tracking(2.4)
                    .foregroundStyle(Theme.accent)
                Text("游戏库")
                    .font(.system(size: 30, weight: .bold, design: .rounded))
                Text("视觉小说口袋盒 · 只提供运行环境，不含游戏内容")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 8)
            Button {
                showImportMenu = true
            } label: {
                Label("导入", systemImage: "plus")
                    .font(.system(size: 14, weight: .semibold))
                    .padding(.horizontal, 14)
                    .frame(height: 38)
                    .foregroundStyle(.white)
                    .background(Theme.accent, in: Capsule())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("导入作品")
        }
    }

    // MARK: - 继续游玩

    private func resumeCard(_ game: Game) -> some View {
        Button {
            playing = game
        } label: {
            HStack(spacing: 13) {
                GameCover(game: game, compact: true)
                    .frame(width: 66, height: 66)
                VStack(alignment: .leading, spacing: 4) {
                    Text("继续游玩")
                        .font(.system(size: 11, weight: .bold))
                        .tracking(1)
                        .foregroundStyle(Theme.accent)
                    Text(game.title)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                    Text("\(game.engine.name) · \(Format.relative(game.lastPlayedAt)) · \(Format.playtime(game.playtimeMs))")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
                Spacer(minLength: 4)
                Image(systemName: "play.fill")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(width: 42, height: 42)
                    .background(Theme.accent, in: Circle())
            }
            .padding(13)
            .background(Theme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .buttonStyle(.plain)
    }

    // MARK: - 书架

    private var librarySection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Text("全部作品")
                    .font(.headline)
                Text("\(store.games.count)")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 2)
                    .background(Theme.chip, in: Capsule())
                Spacer()
                if store.totalSizeBytes > 0 {
                    Text(Format.bytes(store.totalSizeBytes))
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }

            if store.games.isEmpty {
                emptyState
            } else {
                LazyVGrid(columns: columns, spacing: 16) {
                    ForEach(store.games) { game in
                        Button {
                            sheet = .detail(game)
                        } label: {
                            GameCard(game: game)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private var emptyState: some View {
        VStack(spacing: 10) {
            Image(systemName: "books.vertical")
                .font(.system(size: 30, weight: .semibold))
                .foregroundStyle(.secondary)
            Text("书架还是空的")
                .font(.headline)
            Text("点右上角「导入」，选择 ZIP 压缩包或作品文件夹。")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 36)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private var footerNote: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("导入小贴士")
                .font(.footnote.weight(.semibold))
            Text("• 在「文件」App 里长按作品文件夹 → 压缩，再回来导入 ZIP 最省事。\n• 也可以把 ZIP 放进「我的 iPhone › GalBox › Inbox」，导入时直接选它。\n• 导入后的作品与存档只保存在本机，卸载 App 会一并删除。")
                .font(.caption)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.card.opacity(0.6), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    // MARK: - 导入

    private func handlePick(_ result: Result<[URL], Error>, kind: PickKind) {
        switch result {
        case .success(let urls):
            guard let url = urls.first else { return }
            startImport(kind == .zip ? .zip(url) : .folder(url))
        case .failure(let error):
            let ns = error as NSError
            if ns.domain == NSCocoaErrorDomain && ns.code == NSUserCancelledError { return }
            alertMessage = error.localizedDescription
        }
    }

    private func startImport(_ source: ImportSource) {
        guard progress == nil else { return }
        progress = ImportProgressState(fraction: 0, message: "正在准备…")

        let reporter = ImportReporter { fraction, message in
            Task { @MainActor in
                progress = ImportProgressState(fraction: fraction, message: message)
            }
        }

        Task { @MainActor in
            do {
                let game = try await store.importGame(from: source, reporter: reporter)
                progress = nil
                showToast("已导入「\(game.title)」· \(game.engine.name)", duration: 2.6)
                sheet = .detail(game)
            } catch let blocked as EngineBlockedError {
                progress = nil
                sheet = .blocked(blocked.engine)
            } catch {
                progress = nil
                alertMessage = (error as? LocalizedError)?.errorDescription ?? error.localizedDescription
            }
        }
    }

    private func showToast(_ text: String, duration: Double = 2.4) {
        withAnimation(.easeOut(duration: 0.2)) { toast = text }
        toastTask?.cancel()
        toastTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(duration * 1_000_000_000))
            guard !Task.isCancelled else { return }
            withAnimation(.easeIn(duration: 0.25)) { toast = nil }
        }
    }
}
