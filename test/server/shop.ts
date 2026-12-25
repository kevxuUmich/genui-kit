import { vi } from "vitest";
import type { Allowance, AllowanceDraft, Effects, GenuiConfig, JsonObject, JsonValue } from "../../src/core";
import { createGate, memoryAllowances, type Bindings, type Ctx, type GateCall } from "../../src/server";
import { bindings, post, testCtx } from "./request";

const spec = { examples: [], fields: { title: { label: "Title", kind: "text", required: true } } } as const;
const priced = ({ sku, price }: JsonObject): Effects => ({ money: { amount: Number(price), currency: "USD" }, item: { id: typeof sku === "string" ? sku : "", label: "Crew socks" } });

export const shop: GenuiConfig = {
  question: "q",
  none: "n",
  actions: {
    reorder: {
      label: "Reorder", criterion: "Reordering", examples: [], tool: "shop_reorder", effects: priced,
      fields: { sku: { label: "Item", kind: "parsed", required: true }, price: { label: "Price", kind: "parsed", required: true } },
    },
    hold: { ...spec, label: "Hold", criterion: "Holding time", examples: [], tool: "calendar_hold", effects: () => ({}), undo: "binding" },
    trade: { ...spec, label: "Trade", criterion: "Trading", examples: [], tool: "stocks_trade", effects: () => ({ money: { amount: 1, currency: "USD" } }), alwaysAsk: true },
    note: { ...spec, label: "Note", criterion: "Noting", examples: [], tool: "note_write" },
    untooled: { ...spec, label: "Untooled", criterion: "No tool", examples: [], effects: () => ({}), undo: "not_needed" },
  },
};

export const now = new Date("2026-12-15T10:00:00Z");
export const draft: AllowanceDraft = {
  action: "reorder", to: [], item: { id: "sku-1", label: "Crew socks" }, money: { currency: "USD", each: 20, total: 60 }, times: 10, days: 30,
};
export const socks: Allowance = { ...draft, id: "a-socks", grantedAt: now.toISOString() };
export const order = { sku: "sku-1", price: 17 };
export const money = (amount: number) => ({ kind: "money", money: { amount, currency: "USD" } });
export const irreversible = { kind: "irreversible" };
export const ctxOf = (org = "o1", user = "u1", at = now): Ctx => ({ ...testCtx(), org, user, now: at });

export function setup(extra: Partial<Bindings> = {}) {
  const allowances = memoryAllowances();
  const reorder = vi.fn<(fields: JsonObject, ctx: Ctx) => Promise<JsonValue>>(async () => ({ id: "order-1" }));
  const hold = vi.fn<(fields: JsonObject, ctx: Ctx) => Promise<JsonValue>>(async () => ({ id: "hold-1" }));
  const other = vi.fn(async () => ({ id: "other-1" }));
  const undo = vi.fn<(key: string, ctx: Ctx) => Promise<void>>(async () => {});
  const bound = bindings({
    run: { reorder, hold, trade: other, note: other, untooled: other }, undo: { hold: undo }, allowances, now: () => now, ...extra,
  });
  const gate = createGate(shop, bound);
  const call = (tool: string, args: JsonObject, key: string, more: Partial<GateCall> = {}) =>
    gate({ tool, args, key, who: { org: "o1", user: "u1" }, request: post({}), timeZone: "Asia/Tokyo", ...more });
  const used = async (ctx = ctxOf()) => (await allowances.list(ctx)).map((status) => status.used);
  return { allowances, bound, call, hold, other, reorder, undo, used };
}
