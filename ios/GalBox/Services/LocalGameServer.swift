import Foundation
import Network

/// 只监听 127.0.0.1 的极简静态文件 HTTP 服务。
///
/// Web 系作品需要一个真实的 `http://` origin，`localStorage` 存档、`fetch`/XHR、WASM 流式编译才能正常工作。
/// 请求路径带随机 token：`/<token>/g/<gameId>/<relative/path>`，只在本机回环地址可达。
///
/// 端口策略：优先复用上次成功的端口（保存在 UserDefaults），否则从固定候选端口依次尝试。
/// 这样 `http://127.0.0.1:<port>` 的 origin 在大多数启动中保持不变，Web 作品的 localStorage 存档可以跨启动读取；
/// 仅当候选端口被占用而换端口时，旧 origin 下的 localStorage 存档会读不到。
final class LocalGameServer: @unchecked Sendable {
    static let shared = LocalGameServer()

    enum ServerError: LocalizedError {
        case portUnavailable

        var errorDescription: String? {
            switch self {
            case .portUnavailable: return "本地页面服务启动失败（端口被占用或被系统限制）"
            }
        }
    }

    private static let candidatePorts: [UInt16] = [17873, 17874, 17875, 17876, 17877, 17878, 17879, 17880]

    private let queue = DispatchQueue(label: "app.galbox.local-server")
    private let lock = NSLock()
    private let defaults = UserDefaults.standard

    private struct BindAttempt {
        let port: UInt16
        let loopbackOnly: Bool
    }

    private var listener: NWListener?
    private var waitingTimeout: DispatchWorkItem?
    private var starting = false
    private var continuations: [CheckedContinuation<UInt16, Error>] = []
    private var attempts: [BindAttempt] = []
    private var attemptIndex = 0
    private var roots: [String: URL] = [:]
    private var port: UInt16 = 0
    private var token = ""

    private init() {}

    /// 启动服务（多次调用只会启动一次），返回监听端口。
    func start() async throws -> UInt16 {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<UInt16, Error>) in
            queue.async {
                if self.port != 0 {
                    continuation.resume(returning: self.port)
                    return
                }
                self.continuations.append(continuation)
                if self.starting { return }
                self.starting = true

                var ports: [UInt16] = []
                if let saved = self.defaults.object(forKey: "galbox.webPort") as? Int,
                   let savedPort = UInt16(exactly: saved), savedPort >= 1024 {
                    ports.append(savedPort)
                }
                for candidate in Self.candidatePorts where !ports.contains(candidate) {
                    ports.append(candidate)
                }
                // 第一轮只绑定回环地址；若设备上全部失败，第二轮退回绑定本机全部网卡
                // （访问 URL 仍只用 127.0.0.1，且每个会话带随机 token，局域网设备没有 token 拿不到内容）。
                var plan: [BindAttempt] = ports.map { BindAttempt(port: $0, loopbackOnly: true) }
                plan += ports.map { BindAttempt(port: $0, loopbackOnly: false) }
                self.attempts = plan
                self.attemptIndex = 0
                self.tryNextAttemptLocked()
            }
        }
    }

    /// 注册作品根目录并生成入口 URL。
    func makeURL(gameID: String, root: URL, entry: String) -> URL? {
        lock.lock()
        roots[gameID] = root
        let currentPort = port
        let currentToken = token
        lock.unlock()
        guard currentPort != 0, !currentToken.isEmpty else { return nil }

        let encoded = entry.split(separator: "/").map { segment -> String in
            String(segment).addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? String(segment)
        }.joined(separator: "/")
        return URL(string: "http://127.0.0.1:\(currentPort)/\(currentToken)/g/\(gameID)/\(encoded)")
    }

    /// Flash 作品：入口页换成应用内置的 Ruffle 运行器 `/<token>/app/runner-flash.html?swf=<作品内 .swf 地址>`。
    /// 运行器与 `vendor/ruffle/` 随 App 资源打包，`.swf` 与相对资源仍从 `/g/<gameId>/` 读取。
    func makeFlashURL(gameID: String, root: URL, entry: String) -> URL? {
        guard let gameURL = makeURL(gameID: gameID, root: root, entry: entry) else { return nil }
        lock.lock()
        let currentPort = port
        let currentToken = token
        lock.unlock()
        guard currentPort != 0, !currentToken.isEmpty else { return nil }
        guard let encodedSWF = gameURL.path.addingPercentEncoding(withAllowedCharacters: .alphanumerics) else { return nil }
        return URL(string: "http://127.0.0.1:\(currentPort)/\(currentToken)/app/runner-flash.html?swf=\(encodedSWF)")
    }

    /// WASM 运行器引擎（NScripter / RealLive / VNDS）：入口页换成内置 runner-wasm.html。
    /// 作品文件仍走 `/<token>/g/<gameId>/`，文件清单走 `/<token>/api/<gameId>/files`（JSON）。
    func makeWasmURL(gameID: String, root: URL, runtime: String, title: String) -> URL? {
        lock.lock()
        let currentPort = port
        let currentToken = token
        lock.unlock()
        guard currentPort != 0, !currentToken.isEmpty else { return nil }
        let base = "http://127.0.0.1:\(currentPort)/\(currentToken)"
        var comps = URLComponents(string: "\(base)/app/runner-wasm.html")
        comps?.queryItems = [
            URLQueryItem(name: "engine", value: runtime),
            URLQueryItem(name: "id", value: gameID),
            URLQueryItem(name: "native", value: "1"),
            URLQueryItem(name: "base", value: "\(base)/g/\(gameID)/"),
            URLQueryItem(name: "files", value: "\(base)/api/\(gameID)/files"),
            URLQueryItem(name: "title", value: title),
        ]
        return comps?.url
    }

    /// 允许经 `app/` 路由读取的打包资源（其余 bundle 文件不对外暴露）。
    private static func isAppAsset(_ relative: String) -> Bool {
        relative == "runner-flash.html" || relative == "runner-flash.js"
            || relative == "runner-wasm.html" || relative == "runner-wasm.js"
            || relative.hasPrefix("vendor/ruffle/") || relative.hasPrefix("vendor/engines/")
    }

    /// 跨源隔离响应头：与 Web 版 Service Worker 保持一致，Ruffle（WASM）与多线程导出包需要。
    private static let isolationHeaders =
        "Cross-Origin-Opener-Policy: same-origin\r\n" +
        "Cross-Origin-Embedder-Policy: require-corp\r\n" +
        "Cross-Origin-Resource-Policy: same-origin\r\n"

    // MARK: - Listener

    private func tryNextAttemptLocked() {
        guard attemptIndex < attempts.count else {
            finishStart(.failure(ServerError.portUnavailable))
            return
        }
        let attempt = attempts[attemptIndex]
        guard let candidatePort = NWEndpoint.Port(rawValue: attempt.port) else {
            attemptIndex += 1
            tryNextAttemptLocked()
            return
        }

        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        // 回环绑定只通过 requiredLocalEndpoint 指定「地址 + 端口」，on: 传 .any，避免同一端口被指定两次。
        if attempt.loopbackOnly {
            params.requiredLocalEndpoint = NWEndpoint.hostPort(host: NWEndpoint.Host("127.0.0.1"), port: candidatePort)
        }
        let portArg: NWEndpoint.Port = attempt.loopbackOnly ? .any : candidatePort

        do {
            let newListener = try NWListener(using: params, on: portArg)
            self.listener = newListener
            newListener.newConnectionHandler = { [weak self] connection in
                self?.accept(connection)
            }
            newListener.stateUpdateHandler = { [weak self, weak newListener] state in
                guard let self else { return }
                self.queue.async {
                    guard let newListener else { return }
                    self.handleListenerState(state, current: newListener, attempt: attempt)
                }
            }
            newListener.start(queue: queue)
            // 监听器启动初期可能先报 .waiting（系统路径尚未就绪），此时**不要**立刻换端口；
            // 给它 4 秒宽限，超时仍未 ready / 直接 failed 才换下一个候选。
            let timeout = DispatchWorkItem { [weak self, weak newListener] in
                guard let self, let newListener, self.listener === newListener else { return }
                self.retryNextLocked(newListener)
            }
            waitingTimeout?.cancel()
            waitingTimeout = timeout
            queue.asyncAfter(deadline: .now() + 4, execute: timeout)
        } catch {
            listener = nil
            attemptIndex += 1
            tryNextAttemptLocked()
        }
    }

    private func handleListenerState(_ state: NWListener.State, current: NWListener, attempt: BindAttempt) {
        guard listener === current else { return }
        switch state {
        case .ready:
            waitingTimeout?.cancel()
            waitingTimeout = nil
            let newToken = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
            // 以监听器实际绑定的端口为准（正常情况下等于候选端口）
            let boundPort = current.port?.rawValue ?? attempt.port
            lock.lock()
            port = boundPort
            token = newToken
            lock.unlock()
            defaults.set(Int(boundPort), forKey: "galbox.webPort")
            finishStart(.success(boundPort))
        case .failed:
            retryNextLocked(current)
        default:
            // .waiting / .cancelled 等：等待 ready 或 4 秒超时处理
            break
        }
    }

    /// 当前端口绑定失败：取消这一个 listener，换下一个候选端口/绑定方式。
    private func retryNextLocked(_ failedListener: NWListener?) {
        guard listener === failedListener else { return }
        waitingTimeout?.cancel()
        waitingTimeout = nil
        failedListener?.cancel()
        listener = nil
        attemptIndex += 1
        tryNextAttemptLocked()
    }

    private func finishStart(_ result: Result<UInt16, Error>) {
        starting = false
        if case .failure = result {
            waitingTimeout?.cancel()
            waitingTimeout = nil
            listener?.cancel()
            listener = nil
            lock.lock()
            port = 0
            lock.unlock()
        }
        let waiting = continuations
        continuations.removeAll()
        for continuation in waiting {
            continuation.resume(with: result)
        }
    }

    // MARK: - 连接处理

    private func accept(_ connection: NWConnection) {
        connection.start(queue: queue)
        receive(connection, buffer: Data())
    }

    private func receive(_ connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 64 * 1024) { [weak self] data, _, isComplete, error in
            guard let self else { connection.cancel(); return }
            var accumulated = buffer
            if let data, !data.isEmpty { accumulated.append(data) }
            if let headerEnd = accumulated.range(of: Data("\r\n\r\n".utf8)) {
                let headerData = accumulated.subdata(in: accumulated.startIndex..<headerEnd.lowerBound)
                let head = String(decoding: headerData, as: UTF8.self)
                self.respond(on: connection, head: head)
                return
            }
            if error != nil || isComplete || accumulated.count > 32 * 1024 {
                connection.cancel()
                return
            }
            self.receive(connection, buffer: accumulated)
        }
    }

    private enum RangeResult {
        case ok(Int, Int)
        case unsatisfiable
    }

    private func respond(on connection: NWConnection, head: String) {
        let lines = head.components(separatedBy: "\r\n")
        guard let requestLine = lines.first else {
            sendText(connection, status: "400 Bad Request", text: "Bad Request")
            return
        }
        let parts = requestLine.split(separator: " ", omittingEmptySubsequences: true).map(String.init)
        guard parts.count >= 2 else {
            sendText(connection, status: "400 Bad Request", text: "Bad Request")
            return
        }
        let method = parts[0].uppercased()
        guard method == "GET" || method == "HEAD" else {
            sendText(connection, status: "405 Method Not Allowed", text: "Method Not Allowed")
            return
        }

        var headers: [String: String] = [:]
        for line in lines.dropFirst() {
            guard let colon = line.firstIndex(of: ":") else { continue }
            let key = String(line[..<colon]).trimmingCharacters(in: .whitespaces).lowercased()
            let value = String(line[line.index(after: colon)...]).trimmingCharacters(in: .whitespaces)
            if !key.isEmpty { headers[key] = value }
        }

        let target = parts[1]
        let rawPath = target.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init) ?? target
        guard let decoded = rawPath.removingPercentEncoding else {
            sendText(connection, status: "400 Bad Request", text: "Bad Request")
            return
        }
        let components = decoded.split(separator: "/").map(String.init)
        guard components.count >= 3, components[0] == token, !components.contains("..") else {
            sendText(connection, status: "404 Not Found", text: "Not Found")
            return
        }

        let root: URL
        var relative = components.dropFirst(3).joined(separator: "/")
        switch components[1] {
        case "g":
            guard let gameRoot = rootDirectory(for: components[2]) else {
                sendText(connection, status: "403 Forbidden", text: "Forbidden")
                return
            }
            root = gameRoot
            if relative.isEmpty { relative = "index.html" }
        case "api":
            // 作品文件清单（JSON）：/<token>/api/<gameID>/files，供内置 WASM 运行器枚举作品目录
            if components.count == 4, components[3] == "files", let gameRoot = rootDirectory(for: components[2]) {
                sendFileList(connection, root: gameRoot)
                return
            }
            sendText(connection, status: "404 Not Found", text: "Not Found")
            return
        case "app":
            guard relative.isEmpty || Self.isAppAsset(relative), let resources = Bundle.main.resourceURL else {
                sendText(connection, status: "404 Not Found", text: "Not Found")
                return
            }
            root = resources
            if relative.isEmpty { relative = "runner-flash.html" }
        default:
            sendText(connection, status: "404 Not Found", text: "Not Found")
            return
        }

        let rootPath = root.standardizedFileURL.path
        var fileURL = root.appendingPathComponent(relative).standardizedFileURL
        guard fileURL.path == rootPath || fileURL.path.hasPrefix(rootPath + "/") else {
            sendText(connection, status: "403 Forbidden", text: "Forbidden")
            return
        }
        var isDirectory: ObjCBool = false
        if FileManager.default.fileExists(atPath: fileURL.path, isDirectory: &isDirectory), isDirectory.boolValue {
            fileURL.appendPathComponent("index.html")
        }

        guard let data = try? Data(contentsOf: fileURL, options: .mappedIfSafe) else {
            sendText(connection, status: "404 Not Found", text: "GalBox: file not found\n/\(relative)")
            return
        }

        let total = data.count
        let mime = EngineDetector.mimeType(for: relative)
        let isHead = method == "HEAD"
        var status = "200 OK"
        var body = data
        var extraHeaders = ""

        if let rangeHeader = headers["range"], let result = parseRange(rangeHeader, total: total) {
            switch result {
            case .ok(let start, let end):
                status = "206 Partial Content"
                body = data.subdata(in: start..<(end + 1))
                extraHeaders = "Content-Range: bytes \(start)-\(end)/\(total)\r\n"
            case .unsatisfiable:
                let response = "HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */\(total)\r\nContent-Length: 0\r\nAccept-Ranges: bytes\r\nConnection: close\r\n" + Self.isolationHeaders + "\r\n"
                send(connection, Data(response.utf8))
                return
            }
        }

        var header = "HTTP/1.1 \(status)\r\n"
        header += "Content-Type: \(mime)\r\n"
        header += "Content-Length: \(body.count)\r\n"
        header += "Accept-Ranges: bytes\r\n"
        header += "Cache-Control: no-store\r\n"
        header += Self.isolationHeaders
        header += extraHeaders
        header += "Connection: close\r\n\r\n"

        var output = Data(header.utf8)
        if !isHead { output.append(body) }
        send(connection, output)
    }

    private func parseRange(_ header: String, total: Int) -> RangeResult? {
        guard total > 0, header.lowercased().hasPrefix("bytes=") else { return nil }
        let spec = String(header.dropFirst(6)).split(separator: ",").first.map(String.init) ?? ""
        let bounds: [String] = spec.split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
            .map { String($0).trimmingCharacters(in: .whitespaces) }
        guard bounds.count == 2 else { return nil }
        let startText = bounds[0]
        let endText = bounds[1]

        if startText.isEmpty {
            guard let suffix = Int(endText), suffix > 0 else { return .unsatisfiable }
            return .ok(max(0, total - suffix), total - 1)
        }
        guard let start = Int(startText), start >= 0 else { return nil }
        let end: Int
        if endText.isEmpty {
            end = total - 1
        } else {
            guard let rawEnd = Int(endText) else { return nil }
            end = min(rawEnd, total - 1)
        }
        guard start < total, start <= end else { return .unsatisfiable }
        return .ok(start, end)
    }

    /// 列出作品目录下所有普通文件（相对路径 + 字节数），以 JSON 返回给 WASM 运行器。
    private func sendFileList(_ connection: NWConnection, root: URL) {
        let rootPath = root.standardizedFileURL.path
        let keys: [URLResourceKey] = [.isRegularFileKey, .fileSizeKey]
        var items: [[String: Any]] = []
        if let en = FileManager.default.enumerator(at: root, includingPropertiesForKeys: keys) {
            for case let url as URL in en {
                guard let vals = try? url.resourceValues(forKeys: Set(keys)), vals.isRegularFile == true else { continue }
                let full = url.standardizedFileURL.path
                guard full.hasPrefix(rootPath + "/") else { continue }
                let rel = String(full.dropFirst(rootPath.count + 1))
                items.append(["path": rel, "size": vals.fileSize ?? 0])
            }
        }
        items.sort { ($0["path"] as? String ?? "") < ($1["path"] as? String ?? "") }
        let body = (try? JSONSerialization.data(withJSONObject: ["files": items])) ?? Data("{\"files\":[]}".utf8)
        var header = "HTTP/1.1 200 OK\r\n"
        header += "Content-Type: application/json; charset=utf-8\r\n"
        header += "Content-Length: \(body.count)\r\n"
        header += "Cache-Control: no-store\r\n"
        header += Self.isolationHeaders
        header += "Connection: close\r\n\r\n"
        var output = Data(header.utf8)
        output.append(body)
        send(connection, output)
    }

    private func rootDirectory(for gameID: String) -> URL? {
        lock.lock()
        defer { lock.unlock() }
        return roots[gameID]
    }

    private func send(_ connection: NWConnection, _ data: Data) {
        connection.send(content: data, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }

    private func sendText(_ connection: NWConnection, status: String, text: String) {
        let body = Data(text.utf8)
        let header = "HTTP/1.1 \(status)\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: \(body.count)\r\nCache-Control: no-store\r\nConnection: close\r\n" + Self.isolationHeaders + "\r\n"
        var output = Data(header.utf8)
        output.append(body)
        send(connection, output)
    }
}
