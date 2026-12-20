import SwiftUI
import WebKit

/// 承载 Web 系作品的 WKWebView。页面由本机 127.0.0.1 的 `LocalGameServer` 提供。
struct WebGameView: UIViewRepresentable {
    let url: URL
    let reloadToken: Int
    var onLoaded: () -> Void = {}
    var onFailed: (String) -> Void = { _ in }

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        configuration.websiteDataStore = .default()

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.backgroundColor = .black
        if #available(iOS 16.4, *) {
            webView.isInspectable = true
        }

        context.coordinator.onLoaded = onLoaded
        context.coordinator.onFailed = onFailed
        context.coordinator.loadIfNeeded(webView, url: url, reloadToken: reloadToken)
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        context.coordinator.onLoaded = onLoaded
        context.coordinator.onFailed = onFailed
        context.coordinator.loadIfNeeded(webView, url: url, reloadToken: reloadToken)
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        var onLoaded: () -> Void = {}
        var onFailed: (String) -> Void = { _ in }

        private var loadedURL: URL?
        private var lastReloadToken: Int?

        func loadIfNeeded(_ webView: WKWebView, url: URL, reloadToken: Int) {
            if loadedURL != url {
                loadedURL = url
                lastReloadToken = reloadToken
                var request = URLRequest(url: url)
                request.cachePolicy = .reloadIgnoringLocalCacheData
                webView.load(request)
            } else if lastReloadToken != reloadToken {
                lastReloadToken = reloadToken
                webView.reload()
            }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            onLoaded()
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code == NSURLErrorCancelled { return }
            onFailed(error.localizedDescription)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code == NSURLErrorCancelled { return }
            onFailed(error.localizedDescription)
        }

        /// target="_blank" 等新窗口请求：直接在同一个 WebView 内打开。
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url {
                webView.load(URLRequest(url: url))
            }
            return nil
        }
    }
}
