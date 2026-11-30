import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";

const stateShape = z.object({
  checkA: z.boolean(),
  checkB: z.boolean(),
  checkC: z.boolean(),
  checkD: z.boolean(),
  toggleNotify: z.boolean(),
  toggleExtra: z.boolean(),
  sliderValue: z.number().int().min(0).max(100),
  titleText: z.string(),
  memoText: z.string(),
  updatedAt: z.string(),
});

type StateOut = z.infer<typeof stateShape>;

async function ensureRow(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.uiState).where(eq(schema.uiState.id, 1));
  if (rows.length === 0) {
    await db.insert(schema.uiState).values({
      id: 1,
      checkA: false,
      checkB: false,
      checkC: false,
      checkD: false,
      toggleNotify: false,
      toggleExtra: false,
      sliderValue: 0,
      titleText: "",
      memoText: "",
      updatedAt: new Date(),
    });
    const again = await db.select().from(schema.uiState).where(eq(schema.uiState.id, 1));
    return again[0]!;
  }
  return rows[0]!;
}

function toOut(row: typeof schema.uiState.$inferSelect): StateOut {
  return {
    checkA: row.checkA,
    checkB: row.checkB,
    checkC: row.checkC,
    checkD: row.checkD,
    toggleNotify: row.toggleNotify,
    toggleExtra: row.toggleExtra,
    sliderValue: row.sliderValue,
    titleText: row.titleText,
    memoText: row.memoText,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date(0).toISOString(),
  };
}

export const Actions = {
  getState: defineAction({
    description: "Returns all UI state values persisted in the database (checkboxes, toggles, slider, texts).",
    request: z.object({}),
    response: z.object({ state: stateShape }),
    async handler(ctx) {
      const row = await ensureRow(ctx);
      return { state: toOut(row) };
    },
  }),

  updateState: defineAction({
    description: "Updates one or more UI state fields and persists them to the database.",
    request: z.object({
      checkA: z.boolean().optional(),
      checkB: z.boolean().optional(),
      checkC: z.boolean().optional(),
      checkD: z.boolean().optional(),
      toggleNotify: z.boolean().optional(),
      toggleExtra: z.boolean().optional(),
      sliderValue: z.number().int().min(0).max(100).optional(),
      titleText: z.string().max(200).optional(),
      memoText: z.string().max(2000).optional(),
    }),
    response: z.object({ state: stateShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await ensureRow(ctx);
      const patch: Partial<typeof schema.uiState.$inferInsert> = { updatedAt: new Date() };
      if (args.checkA !== undefined) patch.checkA = args.checkA;
      if (args.checkB !== undefined) patch.checkB = args.checkB;
      if (args.checkC !== undefined) patch.checkC = args.checkC;
      if (args.checkD !== undefined) patch.checkD = args.checkD;
      if (args.toggleNotify !== undefined) patch.toggleNotify = args.toggleNotify;
      if (args.toggleExtra !== undefined) patch.toggleExtra = args.toggleExtra;
      if (args.sliderValue !== undefined) patch.sliderValue = args.sliderValue;
      if (args.titleText !== undefined) patch.titleText = args.titleText;
      if (args.memoText !== undefined) patch.memoText = args.memoText;

      await db.update(schema.uiState).set(patch).where(eq(schema.uiState.id, 1));
      const rows = await db.select().from(schema.uiState).where(eq(schema.uiState.id, 1));
      ctx.invalidateQueries();
      return { state: toOut(rows[0]!) };
    },
  }),

  setCheckbox: defineAction({
    description: "Sets a single checkbox (A/B/C/D) to true or false.",
    request: z.object({
      key: z.enum(["A", "B", "C", "D"]),
      value: z.boolean(),
    }),
    response: z.object({ state: stateShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await ensureRow(ctx);
      const patch: Partial<typeof schema.uiState.$inferInsert> = { updatedAt: new Date() };
      if (args.key === "A") patch.checkA = args.value;
      if (args.key === "B") patch.checkB = args.value;
      if (args.key === "C") patch.checkC = args.value;
      if (args.key === "D") patch.checkD = args.value;
      await db.update(schema.uiState).set(patch).where(eq(schema.uiState.id, 1));
      const rows = await db.select().from(schema.uiState).where(eq(schema.uiState.id, 1));
      ctx.invalidateQueries();
      return { state: toOut(rows[0]!) };
    },
  }),

  setToggle: defineAction({
    description: "Sets a toggle switch (notify or extra) to true or false.",
    request: z.object({
      key: z.enum(["notify", "extra"]),
      value: z.boolean(),
    }),
    response: z.object({ state: stateShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await ensureRow(ctx);
      const patch: Partial<typeof schema.uiState.$inferInsert> = { updatedAt: new Date() };
      if (args.key === "notify") patch.toggleNotify = args.value;
      if (args.key === "extra") patch.toggleExtra = args.value;
      await db.update(schema.uiState).set(patch).where(eq(schema.uiState.id, 1));
      const rows = await db.select().from(schema.uiState).where(eq(schema.uiState.id, 1));
      ctx.invalidateQueries();
      return { state: toOut(rows[0]!) };
    },
  }),

  setSlider: defineAction({
    description: "Sets the slider value (0-100) persisted in the database.",
    request: z.object({ value: z.number().int().min(0).max(100) }),
    response: z.object({ state: stateShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await ensureRow(ctx);
      await db.update(schema.uiState).set({ sliderValue: args.value, updatedAt: new Date() }).where(eq(schema.uiState.id, 1));
      const rows = await db.select().from(schema.uiState).where(eq(schema.uiState.id, 1));
      ctx.invalidateQueries();
      return { state: toOut(rows[0]!) };
    },
  }),

  setTexts: defineAction({
    description: "Sets the single-line title text and/or multi-line memo text.",
    request: z.object({
      titleText: z.string().max(200).optional(),
      memoText: z.string().max(2000).optional(),
    }),
    response: z.object({ state: stateShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await ensureRow(ctx);
      const patch: Partial<typeof schema.uiState.$inferInsert> = { updatedAt: new Date() };
      if (args.titleText !== undefined) patch.titleText = args.titleText;
      if (args.memoText !== undefined) patch.memoText = args.memoText;
      await db.update(schema.uiState).set(patch).where(eq(schema.uiState.id, 1));
      const rows = await db.select().from(schema.uiState).where(eq(schema.uiState.id, 1));
      ctx.invalidateQueries();
      return { state: toOut(rows[0]!) };
    },
  }),

  resetState: defineAction({
    description: "Resets all UI state values to their defaults (all off, slider 0, texts empty).",
    request: z.object({}),
    response: z.object({ state: stateShape }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await ensureRow(ctx);
      await db.update(schema.uiState).set({
        checkA: false, checkB: false, checkC: false, checkD: false,
        toggleNotify: false, toggleExtra: false,
        sliderValue: 0, titleText: "", memoText: "", updatedAt: new Date(),
      }).where(eq(schema.uiState.id, 1));
      const rows = await db.select().from(schema.uiState).where(eq(schema.uiState.id, 1));
      ctx.invalidateQueries();
      return { state: toOut(rows[0]!) };
    },
  }),
} satisfies ActionsModule;
