# 保存型Spaceを iPhone 上でローカル実行する手順（Tide × Node版）

Muse の保存型Space（fullstack）を、iPhone 単体・オフラインで開いて操作し、
編集結果を Muse 側の Space へ書き戻すための手順。
2026-12-01 に iPhone 16 実機で一周（clone → 起動 → 操作 → push → 書き戻し検証）を実証済み。

## 全体の流れ

1. 対象Space一式を GitHub リポジトリに置く（このリポジトリがその形）
2. iPhone の Tide: Code Editor で clone する
3. Tide 上で Node版の偽サーバー（local-server.mjs）を起動する
4. Safari で http://127.0.0.1:8765 を開き、Space を操作・編集する
5. 編集結果（local-state.json）を Tide の Git で commit + push する
6. Muse が local-state.json を読み取り、Space のアクション経由で書き戻す

## 前提・重要な注意（先に読むこと）

- **Tide の Python は使わない。** Tide v2.0.1 の Python ランナーには不具合があり、
  テンプレートの main.py を含む全スクリプトが
  `Python runner failed: staticmethod expected 1 argument, got 3`
  で起動できない（再インストールでも不変、2026-12-01 実測）。
  TypeScript / Node ランタイムは正常に動くため、偽サーバーは Node版を使う。
- **Tide のターミナルは本物のシェルではない。** 決まった形のコマンドだけ受け付ける。
  `python3 --version` や `python3 -m ...` のようなオプション指定は「無い」と返る。
  プロジェクトの実行は tide.json + 画面右上の Run ボタンが正規経路。
- **Tide の push は、エラー表示なしに届いていないことがある。**
  push したつもりでも GitHub 側に反映されていない場合があるので、
  書き戻し前に Muse 側で到達確認を必ず行うこと（初回は未達だった実績あり）。
- サーバーは Tide を開いている間だけ動く。アプリを終了すると止まる。

## リポジトリ内の追加ファイル

| ファイル | 役割 |
|---|---|
| `tide.json` | Tide の実行設定。`{"runtime": "node", "entry": "local-server.mjs"}` |
| `local-server.mjs` | 偽サーバーの Node版（本命）。ポート8765、状態は `local-state.json` に保存 |
| `local-server.py` | 偽サーバーの Python版（参考。Juno 等の Python が動く環境用） |
| `local-state.json` | 端末側で編集した状態。Tide が自動生成・更新する。これを push して書き戻す |
| `app.db.b64` | 持ち運び用 DB（app.db の Base64）。Python 経路で使う |

## tide.json について

`tide.json` は Tide のプロジェクト実行設定ファイルで、プロジェクト直下に置く。

```json
{
  "runtime": "node",
  "entry": "local-server.mjs"
}
```

- `runtime`: 実行に使うランタイム（`node`、`python` など）。
- `entry`: 起動するファイル。

**このファイルがあると、画面右上の Run ボタンで `entry` のファイルを実行できる。**
無い場合は Run を押しても「Nothing to run」と表示され、プロジェクトを実行できない。
ターミナルで `run` と打っても同じ実行ができる。

本手順では上記の内容（Node で local-server.mjs を起動）を置くことで、
Run ワンタップで偽サーバーが起動するようにしている。

## ポートについて

- 偽サーバーが待ち受けるポート番号は、`local-server.mjs` の冒頭にある
  `const PORT = 8765;` で決まる。初期値は **8765**。
- Safari で開くアドレスは `http://127.0.0.1:8765`。
  `127.0.0.1` は iPhone 自身を指し、末尾の `8765` がポート番号。
- ポートを変えたい場合は `PORT` の値を変更する。その場合、Safari で開く
  アドレスの番号も同じ値に合わせること。
- 8765 が他のアプリと競合してサーバーが起動できない場合は、
  8766 など別の番号に変えて使う。

## 手順

### 1. Tide を入れる

- App Store で「Tide: Code Editor」（開発者: Kurubaran Anandhan、無料）をインストール。

### 2. リポジトリを clone する

- Tide の Git 機能で、このリポジトリを clone する。
- Private リポジトリの場合、パスワード欄には GitHub の fine-grained PAT を使う。

### 3. サーバーを起動する

- プロジェクトを開き、`tide.json` が上記の内容になっていることを確認する。
- 画面右上の **Run** ボタンを押す（tide.json の設定により local-server.mjs が Node で実行される）。
- 正常ならポート8765で待ち受けに入り、ターミナルは入力待ちのまま止まる（サーバーが回り続けている状態）。

### 4. Space を開いて操作する

- Safari（または Tide の内蔵ブラウザ）で `http://127.0.0.1:8765` を開く。
- チェックボックス・スライダー・テキスト等を操作すると、状態はその場で
  `local-state.json` に保存される。画面を再読み込みしても保持される。

### 5. 編集結果を push する

- Tide の Git 画面で `local-state.json` の変更を commit し、push する。
- **push 後は Muse に「pushした」と伝える。** Muse が GitHub 側で到達を確認する
  （届いていなければ、エラーが出ていなくても再 push が必要）。

### 6. Muse 側の書き戻し（Muse の作業）

1. GitHub API で最新 commit と `local-state.json` を取得する。
2. JSON の各フィールドを Space の `updateState` アクションの引数へそのまま渡す
   （`checkA`〜`checkD`、`toggleNotify`、`toggleExtra`、`sliderValue`、`titleText`、`memoText`）。
3. アクションの応答 state が JSON と全項目一致することを確認して完了。
   （`updatedAt` は Muse 側の書き戻し時刻に更新される）

## 状態フィールドの対応

端末側 JSON と Space の state は同名・同型で対応する。

- `checkA` / `checkB` / `checkC` / `checkD`: 真偽値
- `toggleNotify` / `toggleExtra`: 真偽値
- `sliderValue`: 0〜100 の整数
- `titleText`: 文字列（最大200字）
- `memoText`: 文字列（最大2000字）
- `updatedAt`: ISO 8601（ミリ秒付き）

## トラブルシューティング

- **Python の staticmethod エラーが出る** → Tide v2.0.1 の既知の不具合（本手順では Python を使わないので無視してよい）。
- **push したのに Muse が「届いていない」と言う** → Tide の Git 画面で未 push の commit が残っていないか確認し、もう一度 push する。エラーが出ていなくても未達のことがある。
- **Safari で開けない** → Tide でサーバーが起動中か（Run 済みか、アプリが終了していないか）を確認する。アドレスは `http://127.0.0.1:8765`。
- **画面は出るが保存されない** → サーバーが Node版（local-server.mjs）で起動しているか、プロジェクト直下に `local-state.json` が作られているかを確認する。

## 検証履歴

- 2026-12-01: iPhone 16 + Tide v2.0.1（Node ランタイム）で一周を実証。
  端末で編集（チェックA・B・C ON、D OFF、トグル両方 ON、スライダー32、
  タイトル「今日はいい天気」、メモ「寒いわ！」）→ push（commit「マスターより」）→
  Muse が読み取り Space「UI状態サンプル」へ書き戻し、全項目一致を確認。
