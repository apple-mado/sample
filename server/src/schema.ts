// Drizzle schema for UI state sample.
// Single-row table (id=1) that holds every UI control's persisted value.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const uiState = sqliteTable("ui_state", {
  id: integer("id").primaryKey(),
  checkA: integer("check_a", { mode: "boolean" }).notNull().default(false),
  checkB: integer("check_b", { mode: "boolean" }).notNull().default(false),
  checkC: integer("check_c", { mode: "boolean" }).notNull().default(false),
  checkD: integer("check_d", { mode: "boolean" }).notNull().default(false),
  toggleNotify: integer("toggle_notify", { mode: "boolean" }).notNull().default(false),
  toggleExtra: integer("toggle_extra", { mode: "boolean" }).notNull().default(false),
  sliderValue: integer("slider_value").notNull().default(0),
  titleText: text("title_text").notNull().default(""),
  memoText: text("memo_text").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
