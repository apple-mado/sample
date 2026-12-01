import SwiftUI

struct ContentView: View {
    @State private var owner = "apple-mado"
    @State private var repo = "sample"
    @State private var token = ""
    @State private var status = "未取得"
    @State private var syncing = false
    @State private var contentReady = false
    @State private var reloadToken = 0
    @State private var server: LocalServer?
    @State private var showSettings = true

    private var pageURL: URL { URL(string: "http://127.0.0.1:8765/")! }

    var body: some View {
        VStack(spacing: 0) {
            header
            if showSettings {
                settings
            }
            Divider()
            if contentReady {
                WebView(url: pageURL, reloadToken: reloadToken)
            } else {
                Spacer()
                Text("まだSpaceを取得していません。\n上の「GitHubから取得」を押してください。")
                    .multilineTextAlignment(.center)
                    .foregroundStyle(.secondary)
                    .padding()
                Spacer()
            }
        }
        .onAppear {
            if token.isEmpty { token = Keychain.loadToken() }
            startServerIfNeeded()
            if RepoSync.hasContent() {
                contentReady = true
                status = "取得済みのSpaceを表示中"
            }
        }
    }

    private var header: some View {
        HStack {
            Text("SpaceRunner")
                .font(.headline)
            Spacer()
            Text(status)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(1)
            Button(showSettings ? "閉じる" : "設定") {
                showSettings.toggle()
            }
            .font(.caption)
        }
        .padding(.horizontal)
        .padding(.vertical, 8)
    }

    private var settings: some View {
        VStack(spacing: 8) {
            HStack {
                TextField("owner", text: $owner)
                    .textFieldStyle(.roundedBorder)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
                Text("/")
                TextField("repo", text: $repo)
                    .textFieldStyle(.roundedBorder)
                    .autocorrectionDisabled()
                    .textInputAutocapitalization(.never)
            }
            SecureField("GitHubトークン (fine-grained PAT)", text: $token)
                .textFieldStyle(.roundedBorder)
            HStack {
                Button {
                    Task { await runSync(overwriteDB: false) }
                } label: {
                    Text(syncing ? "取得中…" : "GitHubから取得")
                }
                .buttonStyle(.borderedProminent)
                .disabled(syncing || token.isEmpty)
                Button("DBも上書き") {
                    Task { await runSync(overwriteDB: true) }
                }
                .buttonStyle(.bordered)
                .disabled(syncing || token.isEmpty)
                Button("再読み込み") {
                    reloadToken += 1
                }
                .buttonStyle(.bordered)
                .disabled(!contentReady)
            }
            .font(.caption)
        }
        .padding(.horizontal)
        .padding(.bottom, 8)
    }

    private func startServerIfNeeded() {
        guard server == nil else { return }
        let store = StateStore(path: RepoSync.dbPath())
        let s = LocalServer(staticDir: RepoSync.staticDir(), store: store)
        s.start()
        server = s
    }

    private func runSync(overwriteDB: Bool) async {
        syncing = true
        Keychain.saveToken(token)
        let config = RepoSync.Config(owner: owner, repo: repo, token: token)
        do {
            try await RepoSync.sync(config: config, overwriteDB: overwriteDB) { msg in
                DispatchQueue.main.async { status = msg }
            }
            contentReady = true
            reloadToken += 1
            showSettings = false
        } catch {
            status = "取得失敗: \(error.localizedDescription)"
        }
        syncing = false
    }
}
