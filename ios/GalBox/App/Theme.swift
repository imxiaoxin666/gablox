import SwiftUI

enum Theme {
    static let accent = Color(red: 0.43, green: 0.34, blue: 0.95)
    static let background = Color(.systemGroupedBackground)
    static let card = Color(.secondarySystemGroupedBackground)
    static let chip = Color(.tertiarySystemGroupedBackground)

    private static let palettes: [[Color]] = [
        [Color(hex: 0x3B2FA0), Color(hex: 0x7A5CFF)],
        [Color(hex: 0x1E3A8A), Color(hex: 0x38BDF8)],
        [Color(hex: 0x7C2D5A), Color(hex: 0xF472B6)],
        [Color(hex: 0x0F4C5C), Color(hex: 0x2DD4BF)],
        [Color(hex: 0x5B21B6), Color(hex: 0xFB923C)],
        [Color(hex: 0x312E81), Color(hex: 0x6366F1)],
        [Color(hex: 0x9A3412), Color(hex: 0xFBBF24)],
        [Color(hex: 0x155E75), Color(hex: 0x60A5FA)],
    ]

    /// 按作品 id + 引擎生成稳定的封面渐变。
    static func coverColors(seed: String) -> [Color] {
        let sum = seed.unicodeScalars.reduce(0) { ($0 &* 31 &+ Int($1.value)) & 0xFFFF }
        return palettes[sum % palettes.count]
    }

    static func coverGlyph(_ title: String) -> String {
        let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let first = trimmed.first else { return "◇" }
        if first.isASCII { return String(first).uppercased() }
        return String(first)
    }
}

extension Color {
    init(hex: UInt, alpha: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255.0,
            green: Double((hex >> 8) & 0xFF) / 255.0,
            blue: Double(hex & 0xFF) / 255.0,
            opacity: alpha
        )
    }
}
