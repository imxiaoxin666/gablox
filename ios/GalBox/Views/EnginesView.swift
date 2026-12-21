import SwiftUI

struct EnginesView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""

    private struct EngineGroup: Identifiable {
        let status: EngineStatus
        let items: [EngineInfo]
        var id: String { status.rawValue }
    }

    private var groups: [EngineGroup] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return EngineCatalog.grouped().compactMap { group in
            let items = trimmed.isEmpty
                ? group.items
                : group.items.filter { $0.name.lowercased().contains(trimmed) || $0.key.contains(trimmed) }
            return items.isEmpty ? nil : EngineGroup(status: group.status, items: items)
        }
    }

    var body: some View {
        NavigationStack {
            List {
                ForEach(groups) { group in
                    Section {
                        ForEach(group.items) { info in
                            engineRow(info)
                        }
                    } header: {
                        HStack {
                            Text(group.status.groupTitle)
                            Spacer()
                            Text("\(group.items.count)")
                        }
                        .font(.caption.weight(.semibold))
                    }
                }

                Section {
                    Text("共 \(EngineCatalog.engines.count) 个引擎 · 当前可运行 \(EngineCatalog.webRunnableKeys.count) 个（Web 运行时、内置 Ruffle、Ren'Py Web 导出，以及 NScripter / RealLive / VNDS / KRKR / SiglusEngine 的 WASM 内核）。原生 Ren'Py 工程的移植方案与宿主接口已就绪（docs/renpy-native-port.md）。")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "搜索引擎")
            .navigationTitle("引擎支持清单")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") { dismiss() }
                }
            }
        }
    }

    private func engineRow(_ info: EngineInfo) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Text(EngineCatalog.abbr(info.name))
                .font(.system(size: 13, weight: .heavy, design: .rounded))
                .foregroundStyle(.white)
                .frame(width: 40, height: 40)
                .background(badgeColor(info.status), in: RoundedRectangle(cornerRadius: 11, style: .continuous))

            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(info.name)
                        .font(.system(size: 15, weight: .semibold))
                    Spacer(minLength: 4)
                    Text(info.status.title)
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(badgeColor(info.status))
                        .padding(.horizontal, 7)
                        .padding(.vertical, 2.5)
                        .background(badgeColor(info.status).opacity(0.14), in: Capsule())
                        .lineLimit(1)
                }
                if let note = info.note {
                    Text(note)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                let tags = EngineCatalog.profile(for: info.key).tags
                if !tags.isEmpty {
                    Text(tags.joined(separator: " · "))
                        .font(.caption2.weight(.medium))
                        .foregroundStyle(badgeColor(info.status))
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .padding(.vertical, 3)
    }

    private func badgeColor(_ status: EngineStatus) -> Color {
        switch status {
        case .ready: return Color(hex: 0x16A34A)
        case .beta: return Color(hex: 0x2563EB)
        case .next: return Color(hex: 0xD97706)
        case .plan: return Color(hex: 0x6B7280)
        }
    }
}
