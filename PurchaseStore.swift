import Foundation
import StoreKit

/// StoreKit 2 内购。代码已就绪；上架前在 App Store Connect 创建非消耗型项目后，把 `FeatureFlags.iapEnabled` 打开。
@MainActor
final class PurchaseStore: ObservableObject {
    static let shared = PurchaseStore()
    static let proProductID = "app.galbox.ios.pro"

    @Published private(set) var product: Product?
    @Published private(set) var isPro: Bool
    @Published private(set) var busy = false
    @Published var message: String?

    private var updatesTask: Task<Void, Never>?
    private let defaults = UserDefaults.standard

    private init() {
        isPro = defaults.bool(forKey: "galbox.pro")
    }

    var displayPrice: String? { product?.displayPrice }

    func bootstrap() async {
        startListeningIfNeeded()
        await refreshEntitlements()
        guard FeatureFlags.iapEnabled else { return }
        do {
            let products = try await Product.products(for: [Self.proProductID])
            product = products.first
        } catch {
            // 商品尚未配置或网络不可用：保持静默，设置页会给出说明。
        }
    }

    func buy() async {
        guard let product else {
            message = "内购商品尚未配置：请先在 App Store Connect 创建 \(Self.proProductID)。"
            return
        }
        busy = true
        message = nil
        defer { busy = false }
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                await handle(verification)
            case .userCancelled:
                break
            case .pending:
                message = "购买等待批准，完成后会自动解锁。"
            @unknown default:
                break
            }
        } catch {
            message = "购买没有完成：\(error.localizedDescription)"
        }
    }

    func restore() async {
        busy = true
        message = nil
        defer { busy = false }
        do {
            try await AppStore.sync()
            await refreshEntitlements()
            message = isPro ? "已恢复 Pro。" : "没有找到可恢复的购买。"
        } catch {
            message = "恢复购买失败：\(error.localizedDescription)"
        }
    }

    private func startListeningIfNeeded() {
        guard updatesTask == nil else { return }
        updatesTask = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self else { break }
                await self.handle(result)
            }
        }
    }

    private func refreshEntitlements() async {
        var owned = false
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result,
               transaction.productID == Self.proProductID,
               transaction.revocationDate == nil {
                owned = true
            }
        }
        isPro = owned
        defaults.set(owned, forKey: "galbox.pro")
    }

    private func handle(_ result: VerificationResult<Transaction>) async {
        guard case .verified(let transaction) = result else { return }
        if transaction.productID == Self.proProductID {
            await transaction.finish()
            await refreshEntitlements()
        }
    }
}
