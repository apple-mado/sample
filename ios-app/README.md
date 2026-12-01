# SpaceRunner (iOS)

保存型Spaceを iPhone 上でオフライン実行するための自前アプリ。今朝 Juno で実証した
「クローン → ローカルサーバー → アプリ内表示」を、Swift 1アプリに同梱したもの。

## 仕組み

- 起動すると端末内で小さなHTTPサーバー (127.0.0.1:8765) が立つ
- 「GitHubから取得」で、指定リポジトリの `client/dist/` と `app.db.b64` を
  GitHub API 経由で取得し、アプリの保存領域に展開する (clone の代わり)
- `app.db` は既存のローカル編集を守るため、無いときだけ作る
  (「DBも上書き」ボタンで強制的に取り直せる)
- 画面 (WKWebView) からの `POST /actions` は Swift 側が受けて SQLite を読み書きし、
  実クライアントの契約どおり `{"data": {"state": ...}}` で返す
- ネットワークが無くても表示・保存が完結する (取得と書き戻しだけオンライン時)

現時点の actions 実装は UI状態サンプル (ui_state) 用。
getState / updateState / setCheckbox / setToggle / setSlider / setTexts / resetState に対応。

## ビルド

GitHub Actions (macos) で未署名 .ipa を作る。push すると自動で走り、
Artifacts に `SpaceRunner-ipa` が上がる。署名はインストール時に SideStore が行う。

## 使い方 (端末側)

1. SideStore で SpaceRunner.ipa をインストール
2. アプリを開き、owner / repo と GitHub の fine-grained PAT (対象リポジトリの Contents: Read) を入力
3. 「GitHubから取得」→ Space が表示される
