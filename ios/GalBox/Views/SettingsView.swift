import SwiftUI

@MainActor
struct SettingsView: View {
    @EnvironmentObject private var store: GameStore
    @EnvironmentObject private var purchases: PurchaseStore

    @State private var showEngines = false
    @State private var notice: String?

    private var appVersion: String {
        (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "0.7.0"
    }

    private var buildNumber: String {
        (Bundle.main.infoDictionary?["CFBundleVersion"] as? String) ?? "1"
    }

    var body: some View {
        NavigationStack {
            List {
                runtimeSection
                demoSection
                purchaseSection
                aboutSection
            }
            .navigationTitle("设置")
            .sheet(isPresented: $showEngines) {
                EnginesView()
            }
            .alert("提示", isPresented: Binding(get: { notice != nil }, set: { if !$0 { notice = nil } })) {
                Button("知道了", role: .cancel) { notice = nil }
            } message: {
                Text(notice ?? "")
            }
        }
    }

    // MARK: - 运行环境

    private var runtimeSection: some View {
        Section {
            HStack(spacing: 14) {
                ZStack {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .fill(LinearGradient(colors: [Color(hex: 0x7C5CFF), Color(hex: 0x4A8DFF)], startPoint: .topLeading, endPoint: .bottomTrailing))
                    Image(systemName: "moon.stars.fill")
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundStyle(.white)
                }
                .frame(width: 44, height: 44)

                VStack(alignment: .leading, spacing: 3) {
                    Text("已导入 \(store.games.count) 部作品")
                        .font(.subheadline.weight(.semibold))
                    Text("占用 \(Format.bytes(store.totalSizeBytes)) · 作品与存档只保存在本机")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(.vertical, 2)

            Button {
                showEngines = true
            } label: {
                settingsRow(icon: "square.stack.3d.up.fill", tint: Color(hex: 0x7C5CFF), title: "引擎支持清单", value: "\(store.runnableEngineCount) 个可运行 ›")
            }
        } header: {
            Text("运行环境")
        } footer: {
            Text("当前可运行：HTML5、TyranoScript、WebGAL、Monogatari、RPG Maker MV / MZ，Unity(WebGL)、Godot(Web) 导出包，经内置 Ruffle（WASM）运行的 Flash（.swf）作品，Ren'Py 官方 Web 导出包，以及经内置 WASM 内核运行的 NScripter（含 Umineko Project）、RealLive、VNDS、KRKR（Kirikiroid2）、SiglusEngine、原生 Ren'Py 工程与 PROTOTYPE（LUCA System）。")
        }
    }

    // MARK: - 示例作品

    private var demoSection: some View {
        Section {
            Button {
                restoreDemo()
            } label: {
                settingsRow(
                    icon: "sparkles",
                    tint: Color(hex: 0xF59E0B),
                    title: "恢复示例作品《星灯》",
                    value: store.games.contains(where: { $0.isDemo }) ? "已在库中" : "恢复 ›"
                )
            }
            .disabled(store.games.contains(where: { $0.isDemo }))
        } header: {
            Text("示例作品")
        } footer: {
            Text("内置原创短篇视觉小说，用来体验完整运行流程（对话、选择、存读档、结局）。从库中移除后可以在这里恢复。")
        }
    }

    // MARK: - 内购

    private var purchaseSection: some View {
        Section {
            if FeatureFlags.iapEnabled {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("GalBox Pro")
                                .font(.subheadline.weight(.semibold))
                            Text(purchases.isPro ? "已解锁，感谢支持" : "一次买断，支持后续原生内核的开发与维护")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        Spacer(minLength: 8)
                        if purchases.isPro {
                            Label("PRO", systemImage: "checkmark.seal.fill")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(Theme.accent)
                        } else {
                            Button(purchases.busy ? "处理中…" : "购买 \(purchases.displayPrice ?? "")") {
                                Task { await purchases.buy() }
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(Theme.accent)
                            .disabled(purchases.busy || purchases.product == nil)
                        }
                    }
                    Button("恢复购买") {
                        Task { await purchases.restore() }
                    }
                    .font(.footnote)
                    .disabled(purchases.busy)
                    if let message = purchases.message {
                        Text(message)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    } else if purchases.product == nil {
                        Text("未获取到商品信息：请确认已在 App Store Connect 创建 \(PurchaseStore.proProductID) 且网络可用。")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
                .padding(.vertical, 2)
            } else {
                HStack(alignment: .top, spacing: 12) {
                    Image(systemName: "heart.fill")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(.white)
                        .frame(width: 28, height: 28)
                        .background(Color(hex: 0xEC4899), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                    VStack(alignment: .leading, spacing: 3) {
                        Text("GalBox Pro（上架前启用）")
                            .font(.subheadline.weight(.semibold))
                        Text("StoreKit 2 购买、恢复与权益监听代码已就绪。在 App Store Connect 创建非消耗型项目 \(PurchaseStore.proProductID) 后，把 FeatureFlags.iapEnabled 打开即可显示购买入口。")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(.vertical, 2)
            }
        } header: {
            Text("支持 GalBox")
        }
    }

    // MARK: - 关于

    private var aboutSection: some View {
        Section {
            LabeledContent("版本", value: "\(appVersion)（\(buildNumber)）")
            NavigationLink {
                LicenseView()
            } label: {
                settingsRow(icon: "doc.text.fill", tint: Color(hex: 0x0EA5E9), title: "开源许可与免责声明", value: "")
            }
            LabeledContent("隐私", value: "不收集任何数据")
        } header: {
            Text("关于")
        } footer: {
            Text("GalBox 只提供运行环境，不包含、不下载、不分发任何游戏内容。请仅导入你合法拥有的作品。")
        }
    }

    // MARK: - 组件

    private func settingsRow(icon: String, tint: Color, title: String, value: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: 28, height: 28)
                .background(tint, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            Text(title)
                .font(.subheadline)
                .foregroundStyle(.primary)
            Spacer(minLength: 8)
            if !value.isEmpty {
                Text(value)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
    }

    private func restoreDemo() {
        do {
            try store.restoreDemo()
            notice = "已恢复示例作品，回到游戏库就能看到。"
        } catch {
            notice = (error as? LocalizedError)?.errorDescription ?? error.localizedDescription
        }
    }
}

/// 开源许可与免责声明。
struct LicenseView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                group(
                    title: "免责声明",
                    body: "GalBox 只提供视觉小说的运行环境，不包含、不下载、不分发任何游戏内容，也不提供游戏商店或下载目录。请仅导入你合法拥有的作品；因导入内容引起的版权纠纷由使用者自行承担。"
                )
                group(
                    title: "内置示例《星灯 · 夏夜的小小停电》",
                    body: "示例作品为 GalBox 原创，用于体验运行流程。"
                )
                group(
                    title: "ZIPFoundation",
                    body: "MIT License · Copyright (c) 2017 Thomas Zoechling。用于解压用户导入的 ZIP 压缩包。"
                )
                group(
                    title: "Ruffle（Flash 运行器）",
                    body: "Ruffle 0.8.0 · MIT License 或 Apache License 2.0（双许可）。内置的 WASM 运行时与播放器脚本随应用分发，用于播放用户导入的 .swf 作品；许可证全文见应用内 vendor/ruffle/LICENSE_MIT 与 LICENSE_APACHE，源码见 https://github.com/ruffle-rs/ruffle。Ruffle 与 Adobe 无关，不附带任何 Flash 内容。"
                )
                group(
                    title: "Ren'Py（计划内置的运行时）",
                    body: "Ren'Py 主要部分采用 MIT 许可，部分组件采用 GNU LGPL。若本应用内置 Ren'Py 运行时，将随应用附带许可全文，并在此处与 App Store 描述中注明：\n\nThis program contains free software licensed under a number of licenses, including the GNU Lesser General Public License. A complete list of software is available at http://www.renpy.org/doc/html/license.html."
                )
                group(
                    title: "隐私",
                    body: "GalBox 不收集、不上传任何个人数据；作品文件、存档与设置只保存在本机。Web 系作品由只监听 127.0.0.1 的本地服务提供，外部设备无法访问。"
                )
            }
            .padding(20)
        }
        .background(Theme.background.ignoresSafeArea())
        .navigationTitle("开源许可与免责声明")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func group(title: String, body: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.headline)
            Text(body)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
                .lineSpacing(3)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}
