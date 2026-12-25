import type { AllowanceDraft, JsonObject, Reason } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import { usualProduct } from "./data/products";
import { createLocal } from "./local-route";

const NOW = new Date("2026-12-16T15:00:00Z");
const options = { signal: new AbortController().signal, messageId: "m1", timeZone: "UTC" };
const crew = usualProduct("socks", NOW, "UTC");
const order = (product: JsonObject | null = crew): JsonObject => ({ item: "socks", product, quantity: "1" });
const limit: AllowanceDraft = { action: "buy_product", to: [], item: { id: "crew-socks", label: "Crew socks, 6 pairs" }, money: { currency: "USD", each: 20, total: 60 }, times: 10, days: 30 };
const money: Reason = { kind: "money", money: { amount: 16.99, currency: "USD" } };
const irreversible: Reason = { kind: "irreversible" };
const local = () => createLocal(() => NOW);

test("a reorder asks, runs inside a limit, stops at its total, and asks again once the limit is taken back", async () => {
  const { transport, callAsAgent } = local();
  const reorder = () => callAsAgent("amazon_order", order());
  expect(await reorder()).toEqual({ status: "ask", action: "buy_product", reasons: [money, irreversible] });
  const allowance = await transport.grant(limit, options);
  for (let run = 1; run <= 3; run += 1) expect(await reorder()).toMatchObject({ status: "ran", allowance: { id: allowance.id }, undo: false });
  expect(await transport.allowances(options)).toEqual([{ allowance, used: { times: 3, amount: 50.97 } }]);
  expect(await reorder()).toMatchObject({ status: "ask", reasons: [{ kind: "over_limit", by: "total" }, money, irreversible] });
  await transport.revoke(allowance.id, options);
  expect(await transport.allowances(options)).toEqual([]);
  expect(await reorder()).toEqual({ status: "ask", action: "buy_product", reasons: [money, irreversible] });
});

test("an agent that claims a low price is held to the store's", async () => {
  const { transport, callAsAgent } = local();
  await transport.grant({ ...limit, money: { currency: "USD", each: 10, total: 30 } }, options);
  expect(await callAsAgent("amazon_order", order(crew && { ...crew, price: 0.01 }))).toMatchObject({ status: "ask", reasons: [{ kind: "over_limit", by: "each" }, money, irreversible] });
  expect(await callAsAgent("amazon_order", order(crew && { ...crew, id: "gold-socks" }))).toMatchObject({ status: "ask", reasons: [{ kind: "undescribed" }] });
});

test("a trade always asks, and no limit can be granted for it", async () => {
  const { transport, callAsAgent } = local();
  const trade = { side: "Buy", symbol: "AAPL", unit: "dollars", quantity: "100" };
  expect(await callAsAgent("robinhood_order", trade)).toMatchObject({ status: "ask", reasons: [{ kind: "always_asks" }, { kind: "money" }, irreversible] });
  await expect(transport.grant({ ...limit, action: "trade_stocks", item: { id: "AAPL", label: "Apple" } }, options)).rejects.toMatchObject({ status: 400 });
});

test("a private event runs alone and can be undone, and one with a guest asks", async () => {
  const { transport, callAsAgent } = local();
  const time = (hour: string) => ({ dateTime: `2026-12-16T${hour}:00`, timeZone: "UTC" });
  const hold = { title: "Focus time", start: time("16"), end: time("17") };
  const answer = await callAsAgent("calendar_create_event", hold);
  if (answer.status !== "ran") throw new Error("The hold did not run.");
  expect(answer).toMatchObject({ allowance: null, undo: true });
  expect(await transport.undo({ action: answer.action, key: answer.key }, options)).toEqual({ ok: true });
  const sam = { id: "sam-rivera", label: "Sam Rivera", detail: "sam.rivera@company.example", value: "sam.rivera@company.example" };
  expect(await callAsAgent("calendar_create_event", { ...hold, guests: [sam] })).toEqual({ status: "ask", action: "create_event", reasons: [{ kind: "social", reaches: [{ id: "sam-rivera", label: "Sam Rivera" }] }] });
});
