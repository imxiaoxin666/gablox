import SwiftUI

/// 作品详情底部弹层（对齐 Web 版：元信息 / 开始游玩 / 两步确认移除）。
@MainActor
struct GameDetailSheet: View {
    let initial: Game
    let onPlay: (Game) -> Void

    @EnvironmentObject private var store: GameStore
    @Environment(\.dismiss) private var dismiss
    @State private var confirmDelete = false

    private var game: Game { store.game(withID: initial.id) ?? initial }
    private var runnable: Bool { game.canRunInWebPlayer }

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                coverBanner
                statsRow
                infoCard
                actionArea
            }
            .padding(.bottom, 28)
        }
        .background(Theme.background.ignoresSafeArea())
        .presentationDetents([.large])
        .presentationDragIndicator(.visible)
        .confirmationDialog("移除「\(game.title)」？", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("移除作品与存档", role: .destructive) {
                store.delete(game)
                dismiss()
            }
            Button("取消", role: .cancel) {}
        } message: {
            Text(game.isDemo ? "内置示例会被移除，可在设置里重新恢复。" : "本机上的作品文件与存档会被删除，且无法恢复。")
        }
    }

    // MARK: - 封面

    private var coverBanner: some View {
        ZStack(alignment: .bottomLeading) {
            LinearGradient(colors: Theme.coverColors(seed: game.id + game.engineKey), startPoint: .topLeading, endPoint: .bottomTrailing)
            Circle()
                .fill(Color.white.opacity(0.1))
                .frame(width: 190, height: 190)
                .offset(x: 220, y: -56)
            Circle()
                .stroke(Color.white.opacity(0.16), lineWidth: 1.5)
                .frame(width: 110, height: 110)
                .offset(x: -30, y: 36)

            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 6) {
                    Text(game.engine.name)
                        .font(.system(size: 11, weight: .bold))
                        .padding(.horizontal, 9)
                        .padding(.vertical, 4)
                        .background(Color.white.opacity(0.2), in: Capsule())
                    if game.isDemo {
                        Text("内置示例")
                            .font(.system(size: 11, weight: .bold))
                            .padding(.horizontal, 9)
                            .padding(.vertical, 4)
                            .background(Color.white.opacity(0.2), in: Capsule())
                    }
                }
                .foregroundStyle(.white)

                Text(game.title)
                    .font(.system(size: 23, weight: .bold, design: .rounded))
                    .foregroundStyle(.white)
                    .lineLimit(3)
                    .multilineTextAlignment(.leading)
            }
            .padding(18)
        }
        .frame(height: 188)
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .padding(.horizontal, 16)
        .padding(.top, 24)
    }

    // MARK: - 统计

    private var statsRow: some View {
        HStack(spacing: 10) {
            statCard(title: "体积", value: Format.bytes(game.sizeBytes))
            statCard(title: "文件数", value: "\(game.fileCount)")
            statCard(title: "累计游玩", value: game.playtimeMs < 1000 ? "—" : Format.playtime(game.playtimeMs))
        }
        .padding(.horizontal, 16)
    }

    private func statCard(title: String, value: String) -> some View {
        VStack(spacing: 5) {
            Text(value)
                .font(.system(size: 15, weight: .semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Text(title)
                .font(.caption2)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    // MARK: - 元信息

    private var infoCard: some View {
        VStack(spacing: 0) {
            infoRow("引擎", "\(game.engine.name) · \(game.engine.status.title)")
            divider
            infoRow("状态", runnable ? "可直接运行" : "需要原生内核")
            divider
            infoRow("最近游玩", Format.relative(game.lastPlayedAt))
            divider
            infoRow("导入时间", Format.date(game.importedAt))
            divider
            infoRow("来源文件", game.sourceName)
            if let entry = game.entry {
                divider
                infoRow("启动入口", entry)
            }
        }
        .padding(.horizontal, 14)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .padding(.horizontal, 16)
    }

    private var divider: some View {
        Divider().padding(.leading, 0)
    }

    private func infoRow(_ title: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text(title)
                .font(.subheadline)
                .foregroundStyle(.secondary)
            Spacer(minLength: 12)
            Text(value)
                .font(.subheadline)
                .multilineTextAlignment(.trailing)
                .lineLimit(2)
        }
        .padding(.vertical, 11)
    }

    // MARK: - 操作

    private var actionArea: some View {
        VStack(spacing: 10) {
            Button {
                onPlay(game)
            } label: {
                Label(game.lastPlayedAt == nil ? "开始游玩" : "继续游玩", systemImage: "play.fill")
                    .font(.system(size: 16, weight: .semibold))
                    .frame(maxWidth: .infinity)
                    .frame(height: 50)
                    .foregroundStyle(.white)
                    .background(runnable ? Theme.accent : Color.gray.opacity(0.55), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            .buttonStyle(.plain)
            .disabled(!runnable)

            if !runnable {
                Text(blockReason)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 6)
            }

            Button(role: .destructive) {
                confirmDelete = true
            } label: {
                Text("从库中移除")
                    .font(.system(size: 15, weight: .medium))
                    .frame(maxWidth: .infinity)
                    .frame(height: 44)
            }
            .buttonStyle(.bordered)
            .tint(.red)
        }
        .padding(.horizontal, 16)
        .padding(.top, 2)
    }

    private var blockReason: String {
        if game.needsRenPyRuntime { return RenPyRuntime.notLinkedReason }
        return "「\(game.engine.name)」需要原生内核，当前版本尚未接入。可在设置 → 引擎支持清单里查看支持进度。"
    }
}
