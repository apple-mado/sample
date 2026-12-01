import Foundation

/// GitHub リポジトリから Space の一式 (client/dist と app.db.b64) を取得して
/// アプリ内の保存領域に展開する。「クローン」の代わりに Git Trees API + Raw 取得を使う。
enum RepoSync {
    struct Config {
        var owner: String
        var repo: String
        var branch: String = "main"
        var token: String
    }

    enum SyncError: Error, LocalizedError {
        case http(Int, String)
        case badResponse(String)

        var errorDescription: String? {
            switch self {
            case .http(let code, let path): return "GitHub HTTP \(code): \(path)"
            case .badResponse(let what): return "応答の形式が想定と違います: \(what)"
            }
        }
    }

    /// 保存先ルート: Application Support/SpaceRunner/content
    static func contentRoot() -> URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        let root = base.appendingPathComponent("SpaceRunner/content", isDirectory: true)
        try? FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        return root
    }

    static func staticDir() -> URL {
        contentRoot().appendingPathComponent("client/dist", isDirectory: true)
    }

    static func dbPath() -> String {
        contentRoot().appendingPathComponent("app.db").path
    }

    static func hasContent() -> Bool {
        FileManager.default.fileExists(atPath: staticDir().appendingPathComponent("index.html").path)
    }

    private static func request(config: Config, path: String, raw: Bool) -> URLRequest {
        var req = URLRequest(url: URL(string: "https://api.github.com\(path)")!)
        req.setValue("Bearer \(config.token)", forHTTPHeaderField: "Authorization")
        req.setValue(raw ? "application/vnd.github.raw+json" : "application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("2022-11-28", forHTTPHeaderField: "X-GitHub-Api-Version")
        return req
    }

    /// リポジトリを取得する。app.db は既存のローカル編集を守るため、無いときだけ作る。
    static func sync(config: Config, overwriteDB: Bool, status: @escaping (String) -> Void) async throws {
        let root = contentRoot()
        // 1) ツリー一覧
        status("ファイル一覧を取得中…")
        let treePath = "/repos/\(config.owner)/\(config.repo)/git/trees/\(config.branch)?recursive=1"
        let (treeData, treeResp) = try await URLSession.shared.data(for: request(config: config, path: treePath, raw: false))
        if let http = treeResp as? HTTPURLResponse, http.statusCode != 200 {
            throw SyncError.http(http.statusCode, "git/trees")
        }
        guard
            let treeObj = (try? JSONSerialization.jsonObject(with: treeData)) as? [String: Any],
            let entries = treeObj["tree"] as? [[String: Any]]
        else { throw SyncError.badResponse("tree") }

        let wanted = entries.compactMap { e -> String? in
            guard (e["type"] as? String) == "blob", let p = e["path"] as? String else { return nil }
            if p.hasPrefix("client/dist/") { return p }
            if p == "app.db.b64" { return p }
            return nil
        }
        guard wanted.contains(where: { $0.hasSuffix("index.html") }) else {
            throw SyncError.badResponse("client/dist/index.html が見つかりません")
        }

        // 2) 各ファイルを Raw で取得
        for (i, path) in wanted.enumerated() {
            status("取得中 \(i + 1)/\(wanted.count): \(path)")
            let encoded = path.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? path
            let (data, resp) = try await URLSession.shared.data(for: request(config: config, path: "/repos/\(config.owner)/\(config.repo)/contents/\(encoded)?ref=\(config.branch)", raw: true))
            if let http = resp as? HTTPURLResponse, http.statusCode != 200 {
                throw SyncError.http(http.statusCode, path)
            }
            if path == "app.db.b64" {
                let dbURL = root.appendingPathComponent("app.db")
                if overwriteDB || !FileManager.default.fileExists(atPath: dbURL.path) {
                    guard let b64 = String(data: data, encoding: .utf8),
                          let raw = Data(base64Encoded: b64, options: [.ignoreUnknownCharacters]) else {
                        throw SyncError.badResponse("app.db.b64 のデコード")
                    }
                    try raw.write(to: dbURL, options: [.atomic])
                }
            } else {
                let dest = root.appendingPathComponent(path)
                try FileManager.default.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true)
                try data.write(to: dest, options: [.atomic])
            }
        }
        status("取得完了（\(wanted.count) ファイル）")
    }
}
