DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE ui_state (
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
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO ui_state (id, check_a, check_b, check_c, check_d, toggle_notify, toggle_extra, slider_value, title_text, memo_text, updated_at) VALUES (1, 0, 0, 0, 0, 0, 0, 0, '', '', 0);
