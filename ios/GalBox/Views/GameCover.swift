import SwiftUI

/// 程序化封面：渐变底 + 标题首字，无需为每部作品准备封面图。
struct GameCover: View {
    let game: Game
    var compact: Bool = false

    var body: some View {
        let colors = Theme.coverColors(seed: game.id + game.engineKey)
        ZStack(alignment: .topLeading) {
            LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing)

            GeometryReader { geo in
                Circle()
                    .fill(Color.white.opacity(0.12))
                    .frame(width: geo.size.width * 0.62)
                    .position(x: geo.size.width * 0.84, y: geo.size.height * 0.2)
                Circle()
                    .stroke(Color.white.opacity(0.16), lineWidth: 1.5)
                    .frame(width: geo.size.width * 0.34)
                    .position(x: geo.size.width * 0.1, y: geo.size.height * 0.4)
            }

            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .center, spacing: 4) {
                    Text(game.engine.name)
                        .font(.system(size: compact ? 8 : 9.5, weight: .bold))
                        .foregroundStyle(.white.opacity(0.95))
                        .lineLimit(1)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 3)
                        .background(Color.white.opacity(0.18), in: Capsule())
                    Spacer(minLength: 2)
                    if game.playtimeMs >= 60_000 {
                        Text(Format.shortPlaytime(game.playtimeMs))
                            .font(.system(size: compact ? 8 : 9.5, weight: .semibold))
                            .foregroundStyle(.white.opacity(0.9))
                            .lineLimit(1)
                    }
                }
                Spacer(minLength: 0)
                Text(Theme.coverGlyph(game.title))
                    .font(.system(size: compact ? 24 : 42, weight: .black, design: .serif))
                    .foregroundStyle(.white.opacity(0.93))
                    .lineLimit(1)
                if !compact {
                    Text(game.title)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(.white.opacity(0.94))
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                        .padding(.top, 2)
                }
            }
            .padding(compact ? 8 : 11)
        }
        .aspectRatio(compact ? 1.0 : 0.76, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: compact ? 13 : 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: compact ? 13 : 16, style: .continuous)
                .strokeBorder(Color.white.opacity(0.08), lineWidth: 1)
        )
    }
}

struct GameCard: View {
    let game: Game

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            GameCover(game: game)
            Text(game.title)
                .font(.system(size: 13.5, weight: .semibold))
                .foregroundStyle(.primary)
                .lineLimit(2)
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 4) {
                Text(game.engine.name)
                    .lineLimit(1)
                if game.playtimeMs >= 60_000 {
                    Text("·")
                    Text(Format.playtime(game.playtimeMs))
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            .font(.caption2)
            .foregroundStyle(.secondary)
        }
    }
}
