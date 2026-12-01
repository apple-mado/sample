// local-server.mjs — UI状態サンプル 持ち運び用 偽サーバー (Node版)
//
// Tide (iOS) の Node ランタイムで使う版。Tide の Python ランナーが
// 起動できないため、local-server.py と同じ契約を Node で実装した。
//   node local-server.mjs
// でポート8765に立ち上がり、ビルド済み画面を返しつつ、画面からの
// アクション呼び出し（POST /actions へ {"action": ..., "args": {...}}）
// を受けて状態を読み書きする。応答は {"data": {"state": ...}} 形式。
//
// 状態の保存先は同じフォルダの local-state.json（Node には SQLite が
// 無いため）。Muse 側へ書き戻すときは、この JSON を GitHub 経由で
// 戻してもらい、Muse 側で app.db に変換する。

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 8765;
const BASE_DIR = path.dirname(fileURLToPath(import.meta.url));
const STATE_PATH = path.join(BASE_DIR, "local-state.json");

const STATIC_CANDIDATES = [
  path.join(BASE_DIR, "client", "dist"),
  path.join(BASE_DIR, ".space-build", "client", "dist"),
  path.join(BASE_DIR, "client"),
  BASE_DIR,
];

function findStaticDir() {
  for (const cand of STATIC_CANDIDATES) {
    if (fs.existsSync(path.join(cand, "index.html"))) return cand;
  }
  return BASE_DIR;
}
const STATIC_DIR = findStaticDir();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function defaultState() {
  return {
    checkA: false,
    checkB: false,
    checkC: false,
    checkD: false,
    toggleNotify: false,
    toggleExtra: false,
    sliderValue: 0,
    titleText: "",
    memoText: "",
    updatedAt: new Date(0).toISOString(),
  };
}

function loadState() {
  try {
    const raw = fs.readFileSync(STATE_PATH, "utf-8");
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
}

function saveState(state) {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + "\n");
}

let state = loadState();

function touch() {
  state.updatedAt = new Date().toISOString();
}

const BOOL_FIELDS = [
  "checkA",
  "checkB",
  "checkC",
  "checkD",
  "toggleNotify",
  "toggleExtra",
];

function handleAction(action, args) {
  const name = String(action || "").toLowerCase();
  args = args || {};
  if (name === "getstate") {
    // 読み取りのみ
  } else if (name === "updatestate") {
    for (const key of BOOL_FIELDS) {
      if (key in args) state[key] = !!args[key];
    }
    if ("sliderValue" in args) {
      state.sliderValue = Math.max(0, Math.min(100, Math.trunc(Number(args.sliderValue) || 0)));
    }
    if ("titleText" in args) state.titleText = String(args.titleText).slice(0, 200);
    if ("memoText" in args) state.memoText = String(args.memoText).slice(0, 2000);
    touch();
    saveState(state);
  } else if (name === "setcheckbox") {
    const col = { A: "checkA", B: "checkB", C: "checkC", D: "checkD" }[
      String(args.key || "").toUpperCase()
    ];
    if (col) {
      state[col] = !!args.value;
      touch();
      saveState(state);
    }
  } else if (name === "settoggle") {
    const col = { notify: "toggleNotify", extra: "toggleExtra" }[
      String(args.key || "").toLowerCase()
    ];
    if (col) {
      state[col] = !!args.value;
      touch();
      saveState(state);
    }
  } else if (name === "setslider") {
    state.sliderValue = Math.max(0, Math.min(100, Math.trunc(Number(args.value) || 0)));
    touch();
    saveState(state);
  } else if (name === "settexts") {
    if ("titleText" in args) state.titleText = String(args.titleText).slice(0, 200);
    if ("memoText" in args) state.memoText = String(args.memoText).slice(0, 2000);
    touch();
    saveState(state);
  } else if (name === "resetstate") {
    state = defaultState();
    touch();
    saveState(state);
  } else {
    return { error: "unknown action: " + action };
  }
  return { state };
}

function sendJson(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj), "utf-8");
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
  });
  res.end(body);
}

function serveFile(res, fsPath, headOnly) {
  let raw;
  try {
    raw = fs.readFileSync(fsPath);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("not found");
    return;
  }
  const ext = path.extname(fsPath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Content-Length": raw.length,
  });
  res.end(headOnly ? undefined : raw);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const pathname = decodeURIComponent(url.pathname);

  if (req.method === "POST") {
    if (pathname !== "/actions" && pathname !== "/actions/") {
      sendJson(res, 404, { error: "not found" });
      return;
    }
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      let payload;
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString("utf-8") || "{}");
      } catch (e) {
        sendJson(res, 400, { error: "bad request: " + e.message });
        return;
      }
      const action = payload.action || payload.name || "";
      const args = payload.args || payload.params || {};
      const result = handleAction(action, args);
      if (result.error) sendJson(res, 400, { error: result.error });
      else sendJson(res, 200, { data: result });
    });
    return;
  }

  if (req.method === "GET" || req.method === "HEAD") {
    const headOnly = req.method === "HEAD";
    if (pathname === "/" || pathname === "") {
      const index = path.join(STATIC_DIR, "index.html");
      if (fs.existsSync(index)) return serveFile(res, index, headOnly);
    }
    const candidate = path.normalize(path.join(STATIC_DIR, pathname.replace(/^\/+/, "")));
    if (candidate.startsWith(path.normalize(STATIC_DIR) + path.sep)) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return serveFile(res, candidate, headOnly);
      }
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
        const index = path.join(candidate, "index.html");
        if (fs.existsSync(index)) return serveFile(res, index, headOnly);
      }
    }
    // SPAフォールバック
    const index = path.join(STATIC_DIR, "index.html");
    if (fs.existsSync(index)) return serveFile(res, index, headOnly);
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("not found");
    return;
  }

  res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("method not allowed");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`UI状態サンプル ローカル版 (Node): http://localhost:${PORT}/`);
  console.log(`  画面フォルダ: ${STATIC_DIR}`);
  console.log(`  状態ファイル: ${STATE_PATH}`);
});
