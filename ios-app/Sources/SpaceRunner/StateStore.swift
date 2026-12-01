import Foundation
import SQLite3

/// UI状態サンプルの app.db (ui_state テーブル) を読み書きする。
/// local-server.py の handle_action と同じ契約・同じ項目変換を実装する。
final class StateStore {
    private var db: OpaquePointer?
    private let queue = DispatchQueue(label: "spacerunner.statestore")

    init(path: String) {
        if sqlite3_open_v2(path, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX, nil) == SQLITE_OK {
            exec("""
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
            """)
            exec("INSERT OR IGNORE INTO ui_state (id, updated_at) VALUES (1, 0);")
        }
    }

    deinit {
        if db != nil { sqlite3_close(db) }
    }

    private func exec(_ sql: String) {
        sqlite3_exec(db, sql, nil, nil, nil)
    }

    private func nowMs() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000)
    }

    private func isoString(ms: Int64) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        f.timeZone = TimeZone(secondsFromGMT: 0)
        return f.string(from: Date(timeIntervalSince1970: Double(ms) / 1000.0))
    }

    private func readState() -> [String: Any] {
        var stmt: OpaquePointer?
        let sql = "SELECT check_a, check_b, check_c, check_d, toggle_notify, toggle_extra, slider_value, title_text, memo_text, updated_at FROM ui_state WHERE id = 1"
        var out: [String: Any] = [
            "checkA": false, "checkB": false, "checkC": false, "checkD": false,
            "toggleNotify": false, "toggleExtra": false,
            "sliderValue": 0, "titleText": "", "memoText": "",
            "updatedAt": isoString(ms: 0)
        ]
        if sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK {
            if sqlite3_step(stmt) == SQLITE_ROW {
                func b(_ i: Int32) -> Bool { sqlite3_column_int(stmt, i) != 0 }
                func t(_ i: Int32) -> String {
                    guard let c = sqlite3_column_text(stmt, i) else { return "" }
                    return String(cString: c)
                }
                out["checkA"] = b(0)
                out["checkB"] = b(1)
                out["checkC"] = b(2)
                out["checkD"] = b(3)
                out["toggleNotify"] = b(4)
                out["toggleExtra"] = b(5)
                out["sliderValue"] = Int(sqlite3_column_int(stmt, 6))
                out["titleText"] = t(7)
                out["memoText"] = t(8)
                out["updatedAt"] = isoString(ms: sqlite3_column_int64(stmt, 9))
            }
        }
        sqlite3_finalize(stmt)
        return out
    }

    private func updateFields(_ fields: [(String, Any)]) {
        guard !fields.isEmpty else { return }
        let sets = fields.map { "\($0.0) = ?" }.joined(separator: ", ")
        let sql = "UPDATE ui_state SET \(sets), updated_at = ? WHERE id = ?"
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return }
        var idx: Int32 = 1
        for (_, v) in fields {
            switch v {
            case let n as Int:
                sqlite3_bind_int64(stmt, idx, Int64(n))
            case let s as String:
                sqlite3_bind_text(stmt, idx, s, -1, SQLITE_TRANSIENT)
            default:
                sqlite3_bind_int64(stmt, idx, 0)
            }
            idx += 1
        }
        sqlite3_bind_int64(stmt, idx, nowMs()); idx += 1
        sqlite3_bind_int(stmt, idx, 1)
        sqlite3_step(stmt)
        sqlite3_finalize(stmt)
    }

    /// アクションを実行し {"state": ...} を返す。失敗時は nil とエラー文。
    func handleAction(name rawName: String, args: [String: Any]) -> ([String: Any]?, String?) {
        return queue.sync {
            let name = rawName.lowercased()
            let boolFields: [String: String] = [
                "checkA": "check_a", "checkB": "check_b", "checkC": "check_c", "checkD": "check_d",
                "toggleNotify": "toggle_notify", "toggleExtra": "toggle_extra"
            ]
            switch name {
            case "getstate":
                break
            case "updatestate":
                var fields: [(String, Any)] = []
                for (key, col) in boolFields {
                    if let v = args[key] as? Bool { fields.append((col, v ? 1 : 0)) }
                }
                if let v = args["sliderValue"] as? NSNumber {
                    fields.append(("slider_value", max(0, min(100, v.intValue))))
                }
                if let v = args["titleText"] as? String {
                    fields.append(("title_text", String(v.prefix(200))))
                }
                if let v = args["memoText"] as? String {
                    fields.append(("memo_text", String(v.prefix(2000))))
                }
                updateFields(fields)
            case "setcheckbox":
                let col = ["A": "check_a", "B": "check_b", "C": "check_c", "D": "check_d"][(args["key"] as? String ?? "").uppercased()]
                if let col {
                    updateFields([(col, (args["value"] as? Bool ?? false) ? 1 : 0)])
                }
            case "settoggle":
                let col = ["notify": "toggle_notify", "extra": "toggle_extra"][(args["key"] as? String ?? "").lowercased()]
                if let col {
                    updateFields([(col, (args["value"] as? Bool ?? false) ? 1 : 0)])
                }
            case "setslider":
                let v = (args["value"] as? NSNumber)?.intValue ?? 0
                updateFields([("slider_value", max(0, min(100, v)))])
            case "settexts":
                var fields: [(String, Any)] = []
                if let v = args["titleText"] as? String { fields.append(("title_text", String(v.prefix(200)))) }
                if let v = args["memoText"] as? String { fields.append(("memo_text", String(v.prefix(2000)))) }
                updateFields(fields)
            case "resetstate":
                updateFields([
                    ("check_a", 0), ("check_b", 0), ("check_c", 0), ("check_d", 0),
                    ("toggle_notify", 0), ("toggle_extra", 0), ("slider_value", 0),
                    ("title_text", ""), ("memo_text", "")
                ])
            default:
                return (nil, "unknown action: \(rawName)")
            }
            return (["state": readState()], nil)
        }
    }
}

private let SQLITE_TRANSIENT = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
