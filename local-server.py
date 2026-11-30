#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
local-server.py — UI状態サンプル 持ち運び用 偽サーバー

Museの実行環境では使われません。iPhoneの iSH などで
    python3 local-server.py
と実行すると、ポート8765で小さなサーバーが立ち上がり、
ビルド済みの画面を返しつつ、画面からのアクション呼び出し
（POST ./actions へ {"action": ..., "args": {...}}）を受けて
同じフォルダにある app.db (SQLite) を読み書きします。

Python標準ライブラリのみ使用（http.server + sqlite3）。
"""

import json
import os
import sqlite3
import sys
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

PORT = 8765
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "app.db")

# ビルド済み画面を探す候補（最初に index.html が見つかった場所を使う）
STATIC_CANDIDATES = [
    os.path.join(BASE_DIR, "client", "dist"),
    os.path.join(BASE_DIR, ".space-build", "client", "dist"),
    os.path.join(BASE_DIR, "client"),
    BASE_DIR,
]


def find_static_dir():
    for cand in STATIC_CANDIDATES:
        if os.path.isfile(os.path.join(cand, "index.html")):
            return cand
    return BASE_DIR


STATIC_DIR = find_static_dir()

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS ui_state (
  id INTEGER PRIMARY KEY,
  check_a INTEGER NOT NULL DEFAULT 0,
  check_b INTEGER NOT NULL DEFAULT 0,
  check_c INTEGER NOT NULL DEFAULT 0,
  check_d INTEGER NOT NULL DEFAULT 0,
  toggle_notify INTEGER NOT NULL DEFAULT 0,
  toggle_extra INTEGER NOT NULL DEFAULT 0,
  slider_value INTEGER NOT NULL DEFAULT 0,
  title_text TEXT NOT NULL DEFAULT '',
  memo_text TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL DEFAULT 0
);
"""

COLUMNS = (
    "check_a, check_b, check_c, check_d, toggle_notify, toggle_extra,"
    " slider_value, title_text, memo_text, updated_at"
)


def now_ms():
    return int(datetime.now(timezone.utc).timestamp() * 1000)


def ms_to_iso(ms):
    if not ms:
        return datetime.fromtimestamp(0, tz=timezone.utc).strftime(
            "%Y-%m-%dT%H:%M:%S.000Z"
        )
    dt = datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{int(ms % 1000):03d}Z"


def connect():
    conn = sqlite3.connect(DB_PATH)
    conn.execute(CREATE_TABLE_SQL)
    conn.execute(
        "INSERT OR IGNORE INTO ui_state (id, updated_at) VALUES (1, 0)"
    )
    conn.commit()
    return conn


def read_state(conn):
    row = conn.execute(
        f"SELECT {COLUMNS} FROM ui_state WHERE id = 1"
    ).fetchone()
    if row is None:
        conn.execute(
            "INSERT OR IGNORE INTO ui_state (id, updated_at) VALUES (1, 0)"
        )
        conn.commit()
        row = conn.execute(
            f"SELECT {COLUMNS} FROM ui_state WHERE id = 1"
        ).fetchone()
    return {
        "checkA": bool(row[0]),
        "checkB": bool(row[1]),
        "checkC": bool(row[2]),
        "checkD": bool(row[3]),
        "toggleNotify": bool(row[4]),
        "toggleExtra": bool(row[5]),
        "sliderValue": int(row[6]),
        "titleText": row[7] or "",
        "memoText": row[8] or "",
        "updatedAt": ms_to_iso(int(row[9] or 0)),
    }


def update_fields(conn, fields):
    """fields: dict of DB column -> value. updated_at も更新する。"""
    if not fields:
        return
    sets = ", ".join(f"{col} = ?" for col in fields)
    values = list(fields.values()) + [now_ms(), 1]
    conn.execute(
        f"UPDATE ui_state SET {sets}, updated_at = ? WHERE id = ?",
        values,
    )
    conn.commit()


BOOL_FIELDS = {
    "checkA": "check_a",
    "checkB": "check_b",
    "checkC": "check_c",
    "checkD": "check_d",
    "toggleNotify": "toggle_notify",
    "toggleExtra": "toggle_extra",
}


def handle_action(action, args):
    """アクション名（大文字小文字は無視）を受けて {"state": ...} を返す。"""
    name = (action or "").lower()
    args = args or {}
    conn = connect()
    try:
        if name == "getstate":
            pass  # 読み取りのみ
        elif name == "updatestate":
            fields = {}
            for key, col in BOOL_FIELDS.items():
                if key in args:
                    fields[col] = 1 if args[key] else 0
            if "sliderValue" in args:
                fields["slider_value"] = max(
                    0, min(100, int(args["sliderValue"]))
                )
            if "titleText" in args:
                fields["title_text"] = str(args["titleText"])[:200]
            if "memoText" in args:
                fields["memo_text"] = str(args["memoText"])[:2000]
            update_fields(conn, fields)
        elif name == "setcheckbox":
            col = {
                "A": "check_a",
                "B": "check_b",
                "C": "check_c",
                "D": "check_d",
            }.get(str(args.get("key", "")).upper())
            if col:
                update_fields(conn, {col: 1 if args.get("value") else 0})
        elif name == "settoggle":
            col = {"notify": "toggle_notify", "extra": "toggle_extra"}.get(
                str(args.get("key", "")).lower()
            )
            if col:
                update_fields(conn, {col: 1 if args.get("value") else 0})
        elif name == "setslider":
            update_fields(
                conn,
                {
                    "slider_value": max(
                        0, min(100, int(args.get("value", 0)))
                    )
                },
            )
        elif name == "settexts":
            fields = {}
            if "titleText" in args:
                fields["title_text"] = str(args["titleText"])[:200]
            if "memoText" in args:
                fields["memo_text"] = str(args["memoText"])[:2000]
            update_fields(conn, fields)
        elif name == "resetstate":
            update_fields(
                conn,
                {
                    "check_a": 0,
                    "check_b": 0,
                    "check_c": 0,
                    "check_d": 0,
                    "toggle_notify": 0,
                    "toggle_extra": 0,
                    "slider_value": 0,
                    "title_text": "",
                    "memo_text": "",
                },
            )
        else:
            return None, f"unknown action: {action}"
        return {"state": read_state(conn)}, None
    finally:
        conn.close()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=STATIC_DIR, **kw)

    def log_message(self, fmt, *args):  # 画面を汚さない程度に残す
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def do_POST(self):
        path = urlparse(self.path).path
        if path not in ("/actions", "/actions/"):
            self.send_json(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length > 0 else b"{}"
            payload = json.loads(raw.decode("utf-8") or "{}")
        except Exception as e:  # noqa: BLE001
            self.send_json(400, {"error": f"bad request: {e}"})
            return
        # 形式ゆらぎに対応: {"action":..., "args": {...}} を基本に、
        # {"name":..., "params": {...}} 等も拾う
        action = payload.get("action") or payload.get("name") or ""
        args = payload.get("args") or payload.get("params") or {}
        result, err = handle_action(action, args)
        if err:
            self.send_json(400, {"error": err})
        else:
            self.send_json(200, result)

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_head(self):
        # SPAフォールバック: 実ファイルがなければ index.html を返す
        path = urlparse(self.path).path
        if path not in ("/", ""):
            fs_path = os.path.join(STATIC_DIR, path.lstrip("/"))
            if not os.path.isfile(fs_path):
                index = os.path.join(STATIC_DIR, "index.html")
                if os.path.isfile(index):
                    f = open(index, "rb")
                    self.send_response(200)
                    self.send_header(
                        "Content-Type", "text/html; charset=utf-8"
                    )
                    self.send_header(
                        "Content-Length", str(os.fstat(f.fileno()).st_size)
                    )
                    self.end_headers()
                    return f
        return super().send_head()


class Server(ThreadingHTTPServer):
    # リクエストごとにスレッドを立てて同時処理する（1件の遅い/切れた
    # リクエストが後続を全部詰まらせないようにする）。
    daemon_threads = True

    def handle_error(self, request, client_address):
        # BrokenPipeError / ConnectionResetError は、クライアント
        # （Safari）が応答の途中で接続を切ったときに起きる無害な
        # エラー。トレースバックを出さず静かに無視する。
        exc = sys.exc_info()[1]
        if isinstance(exc, (BrokenPipeError, ConnectionResetError)):
            return
        super().handle_error(request, client_address)


def main():
    if not os.path.isfile(os.path.join(STATIC_DIR, "index.html")):
        print(
            "警告: ビルド済みの index.html が見つかりません。"
            " client/dist などに画面一式があるか確認してください。",
            file=sys.stderr,
        )
    server = Server(("0.0.0.0", PORT), Handler)
    print(f"UI状態サンプル ローカル版: http://localhost:{PORT}/")
    print(f"  画面フォルダ: {STATIC_DIR}")
    print(f"  DB: {DB_PATH}")
    print("終了は Ctrl+C")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
