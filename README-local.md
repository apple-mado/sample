# iPhoneでローカル版を開く手順

このSpaceを持ち運んで、iPhone上だけで（オフラインで）開くための手順です。
Muse側のSpaceとは同期されません。状態はiPhone側にコピーした app.db に保存される、独立した複製として動きます。

## 必要なもの

- iPhone
- iSH アプリ（App Storeで無料。iPhoneの中でLinuxが動くアプリ）

## 手順

1. **iSHを入れる**
   App Storeで「iSH Shell」をインストールして開く。

2. **Pythonを入れる**
   iSHの画面で以下を実行する。
   ```
   apk update
   apk add python3
   ```

3. **ファイル一式をコピーする**
   GitHubリポジトリ（または受け取ったzip）から、このプロジェクト一式をiPhoneに持ってくる。
   - ファイルアプリでzipを展開する
   - iSHから見える場所に置く。iSH側で外部フォルダを取り込む場合は:
     ```
     mount -t ios . /mnt
     ```
     でフォルダを選ぶと `/mnt` の下にファイルが見える。作業フォルダへコピーする。
   - 必要なのは主に `local-server.py`、`app.db`、ビルド済みの画面（`client/dist/`）。

4. **偽サーバーを起動する**
   ファイルを置いたフォルダで実行する。
   ```
   cd <ファイルを置いたフォルダ>
   python3 local-server.py
   ```
   `http://localhost:8765/` と表示されれば起動完了。iSHを開いている間だけサーバーは生きる（裏に回るとiOSに止められることがある）。

5. **Safariで開く**
   Safariで `http://localhost:8765/` を開く。
   Muse側のSpaceの先頭にある「Safariで開く」ボタンも、同じアドレスへのリンクになっている（localhostで開いているときだけ表示される）。

## 仕組みメモ

- `local-server.py` はPython標準ライブラリだけの小さなサーバーで、画面の表示と、状態の読み書き（getState / 更新 / resetState）を同じフォルダの `app.db` に対して行う。
- チェックや入力はiPhone側の app.db に保存される。Muse側へ戻したいときは、その app.db を送り返して差し替える（構造は変えず、データだけの差し替えが安全）。
