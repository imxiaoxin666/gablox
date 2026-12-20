import SwiftUI

struct ImportProgressState: Equatable {
    var fraction: Double
    var message: String
}

/// 导入进度遮罩：与 Web 版一致，明确提示保持前台。
struct ImportOverlay: View {
    let progress: ImportProgressState

    var body: some View {
        ZStack {
            Color.black.opacity(0.55).ignoresSafeArea()
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 8) {
                    ProgressView()
                        .tint(.white)
                    Text("正在导入作品")
                        .font(.headline)
                        .foregroundStyle(.white)
                }
                ProgressView(value: min(max(progress.fraction, 0), 1))
                    .tint(Theme.accent)
                Text(progress.message)
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.78))
                    .lineLimit(2)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Text("请保持 GalBox 在前台，导入完成前不要锁屏。")
                    .font(.caption2)
                    .foregroundStyle(.white.opacity(0.5))
            }
            .padding(20)
            .frame(maxWidth: 300)
            .background(Color(hex: 0x1C1B2E), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .strokeBorder(Color.white.opacity(0.1), lineWidth: 1)
            )
        }
        .transition(.opacity)
    }
}

/// 引擎已识别但本版无法运行时的说明弹层（对齐 Web 版的拦截弹层）。
struct BlockedEngineSheet: View {
    let info: EngineInfo
    @Environment(\.dismiss) private var dismiss

    private var explanation: String {
        switch info.key {
        case "renpy":
            return "Ren'Py 原生内核的移植方案与宿主接口已经就绪，但还需要在 macOS + Xcode 上构建 renios 运行时并链接进本工程。当前版本导入时会拦截这部作品，不会占用存储。"
        case "krkr", "nscript":
            return "「\(info.name)」属于下一批原生内核，需要把开源内核移植为 iOS 库后才能在 App 内运行。当前版本只识别、不写入，不会占用存储。"
        case "flash":
            return "Flash 作品将以内置 Ruffle(WASM) 运行，计划在后续版本接入。当前版本只识别、不写入，不会占用存储。"
        case "unknown":
            return "没有在文件里找到可识别的引擎特征，也没有可作为入口的 index.html。请确认压缩的是完整的游戏目录（不是只压了游戏里的某一个子文件夹）。"
        default:
            return "这个引擎多为社区复刻或逆向内核，兼容成本与法律风险较高，暂不支持。当前版本只识别、不写入，不会占用存储。"
        }
    }

    var body: some View {
        VStack(spacing: 14) {
            ZStack {
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(LinearGradient(colors: [Color(hex: 0x7C5CFF), Color(hex: 0x4A8DFF)], startPoint: .topLeading, endPoint: .bottomTrailing))
                Text(EngineCatalog.abbr(info.name))
                    .font(.system(size: 22, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
            }
            .frame(width: 68, height: 68)

            Text(info.name)
                .font(.title3.weight(.bold))
                .multilineTextAlignment(.center)

            Text("\(info.status.title) · 暂时不能运行")
                .font(.caption.weight(.semibold))
                .foregroundStyle(.orange)
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(Color.orange.opacity(0.14), in: Capsule())

            Text(explanation)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)

            if let note = info.note, info.key != "renpy" {
                Text(note)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .padding(12)
                    .frame(maxWidth: .infinity)
                    .background(Theme.chip, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            }

            Button {
                dismiss()
            } label: {
                Text("知道了")
                    .font(.system(size: 15, weight: .semibold))
                    .frame(maxWidth: .infinity)
                    .frame(height: 46)
            }
            .buttonStyle(.borderedProminent)
            .tint(Theme.accent)
            .padding(.top, 2)
        }
        .padding(22)
        .presentationDetents([.fraction(0.62), .large])
        .presentationDragIndicator(.visible)
    }
}
