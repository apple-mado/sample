import Foundation
import Network

/// 127.0.0.1:8765 で待ち受ける小さなHTTPサーバー。
/// 静的ファイル (client/dist) の配信と POST /actions の処理を行う。local-server.py の Swift 版。
final class LocalServer {
    private let staticDir: URL
    private let store: StateStore
    private var listener: NWListener?
    private let queue = DispatchQueue(label: "spacerunner.server")

    static let port: NWEndpoint.Port = 8765

    init(staticDir: URL, store: StateStore) {
        self.staticDir = staticDir
        self.store = store
    }

    func start() {
        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        do {
            let l = try NWListener(using: params, on: Self.port)
            l.newConnectionHandler = { [weak self] conn in
                self?.handle(connection: conn)
            }
            l.start(queue: queue)
            listener = l
        } catch {
            NSLog("LocalServer start failed: \(error)")
        }
    }

    private func handle(connection: NWConnection) {
        connection.start(queue: queue)
        receive(connection: connection, buffer: Data())
    }

    private func receive(connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
            guard let self else { return }
            var buf = buffer
            if let data { buf.append(data) }
            if let req = self.parseRequest(buf) {
                let response = self.respond(to: req)
                connection.send(content: response, completion: .contentProcessed { _ in
                    connection.cancel()
                })
                return
            }
            if isComplete || error != nil {
                connection.cancel()
                return
            }
            self.receive(connection: connection, buffer: buf)
        }
    }

    private struct Request {
        var method: String
        var path: String
        var body: Data
    }

    private func parseRequest(_ data: Data) -> Request? {
        guard let headerEnd = data.range(of: Data("\r\n\r\n".utf8)) else { return nil }
        let headerData = data.subdata(in: 0..<headerEnd.lowerBound)
        guard let header = String(data: headerData, encoding: .utf8) else { return nil }
        let lines = header.components(separatedBy: "\r\n")
        guard let first = lines.first else { return nil }
        let parts = first.split(separator: " ")
        guard parts.count >= 2 else { return nil }
        var contentLength = 0
        for line in lines.dropFirst() {
            let kv = line.split(separator: ":", maxSplits: 1)
            if kv.count == 2, kv[0].trimmingCharacters(in: .whitespaces).lowercased() == "content-length" {
                contentLength = Int(kv[1].trimmingCharacters(in: .whitespaces)) ?? 0
            }
        }
        let bodyStart = headerEnd.upperBound
        guard data.count - bodyStart >= contentLength else { return nil }
        let body = contentLength > 0 ? data.subdata(in: bodyStart..<(bodyStart + contentLength)) : Data()
        let rawPath = String(parts[1])
        let path = rawPath.split(separator: "?").first.map(String.init) ?? rawPath
        return Request(method: String(parts[0]), path: path.removingPercentEncoding ?? path, body: body)
    }

    private func respond(to req: Request) -> Data {
        if req.method == "POST" {
            if req.path == "/actions" || req.path == "/actions/" {
                return handleActions(body: req.body)
            }
            return jsonResponse(code: 404, obj: ["error": "not found"])
        }
        return serveStatic(path: req.path)
    }

    private func handleActions(body: Data) -> Data {
        guard
            let obj = (try? JSONSerialization.jsonObject(with: body)) as? [String: Any]
        else {
            return jsonResponse(code: 400, obj: ["error": "bad request"])
        }
        let action = (obj["action"] as? String) ?? (obj["name"] as? String) ?? ""
        let args = (obj["args"] as? [String: Any]) ?? (obj["params"] as? [String: Any]) ?? [:]
        let (result, err) = store.handleAction(name: action, args: args)
        if let err {
            return jsonResponse(code: 400, obj: ["error": err])
        }
        // 実クライアントは応答JSONの data フィールドだけを読む
        return jsonResponse(code: 200, obj: ["data": result ?? [:]])
    }

    private func serveStatic(path: String) -> Data {
        let index = staticDir.appendingPathComponent("index.html")
        var target: URL?
        if path == "/" || path.isEmpty {
            target = index
        } else {
            let candidate = staticDir.appendingPathComponent(String(path.drop(while: { $0 == "/" })))
            let normalized = candidate.standardizedFileURL
            if normalized.path.hasPrefix(staticDir.standardizedFileURL.path),
               FileManager.default.fileExists(atPath: normalized.path),
               !isDirectory(normalized) {
                target = normalized
            } else {
                target = index // SPAフォールバック
            }
        }
        guard let file = target, let data = try? Data(contentsOf: file) else {
            return httpResponse(code: 404, contentType: "text/plain; charset=utf-8", body: Data("not found".utf8))
        }
        return httpResponse(code: 200, contentType: contentType(for: file), body: data)
    }

    private func isDirectory(_ url: URL) -> Bool {
        var v: ObjCBool = false
        return FileManager.default.fileExists(atPath: url.path, isDirectory: &v) && v.boolValue
    }

    private func contentType(for url: URL) -> String {
        switch url.pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "svg": return "image/svg+xml"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "woff": return "font/woff"
        case "woff2": return "font/woff2"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }

    private func jsonResponse(code: Int, obj: [String: Any]) -> Data {
        let body = (try? JSONSerialization.data(withJSONObject: obj)) ?? Data("{}".utf8)
        return httpResponse(code: code, contentType: "application/json; charset=utf-8", body: body)
    }

    private func httpResponse(code: Int, contentType: String, body: Data) -> Data {
        let reason = code == 200 ? "OK" : (code == 400 ? "Bad Request" : "Not Found")
        var head = "HTTP/1.1 \(code) \(reason)\r\n"
        head += "Content-Type: \(contentType)\r\n"
        head += "Content-Length: \(body.count)\r\n"
        head += "Connection: close\r\n\r\n"
        var out = Data(head.utf8)
        out.append(body)
        return out
    }
}
