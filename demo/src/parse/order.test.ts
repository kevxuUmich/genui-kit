import { words } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import { EXAMPLES } from "../screens/phrases";
import { purchaseContext } from "../data/products";
import { draftOrder, readOrder } from "./order";

const ctx = { now: new Date("2026-12-16T15:00:00Z"), timeZone: "UTC", locale: "en-US" };
const crew = { id: "crew-socks", price: 16.99 };
const alkaline = { id: "alkaline-aa", price: 13.49 };
const optionsFor = (text: string) => purchaseContext({ item: readOrder(text, ctx).item }, ctx.now, ctx.timeZone);

test("an order preselects the usual product and leaves product empty when there is none", () => {
  expect(readOrder("buy socks from amazon", ctx)).toMatchObject({ item: "socks", quantity: "1", product: crew });
  expect(readOrder("get a desk lamp from amazon", ctx)).toEqual({ item: "desk lamp", quantity: "1", product: null });
  expect(readOrder("buy something from amazon", ctx)).toEqual({ item: "", quantity: "1", product: null });
});

test.each([
  ["order 12 AA batteries from amazon", "1"],
  ["order 30 AA batteries from amazon", "2"],
  ["buy 6 pairs of socks from amazon", "1"],
  ["buy 7 pairs of socks from amazon", "2"],
  ["buy a pair of socks from amazon", "1"],
  ["buy two packs of AA batteries from amazon", "2"],
  ["buy a pack of socks from amazon", "1"],
  ["order 3 boxes of AA batteries from amazon", "3"],
  ["order 1 box of AA batteries from amazon", "1"],
  ["buy 24 pack AA batteries from amazon", "1"],
  ["buy a 24 pack of AA batteries from amazon", "1"],
  ["buy 6 pack socks from amazon", "1"],
  ["order two 24 pack AA batteries from amazon", "2"],
  ["order 2 24-pack AA batteries from amazon", "2"],
  ["buy two 6-pack socks from amazon", "2"],
  ["order 2 box of AA batteries from amazon", "2"],
  ["order two phone chargers from amazon", "2"],
  ["buy 12 kayaks from amazon", "12"],
  ["buy 1.5 AA batteries from amazon", null],
  ["buy 1000 pairs of socks from amazon", null],
])("'%s' orders a quantity of %s", (text, quantity) => {
  expect(readOrder(text, ctx).quantity).toBe(quantity);
});

test.each([
  ["order more socks from amazon", crew],
  ["buy another pair of socks from amazon", crew],
  ["buy my usual socks from amazon", crew],
  ["buy the same socks from amazon", crew],
  ["buy socks again from amazon", crew],
  ["buy two packs of AA batteries from amazon", alkaline],
  ["order a box of AA batteries from amazon", alkaline],
  ["order 3 boxes of AA batteries from amazon", alkaline],
  ["buy a pack of socks from amazon", crew],
  ["reorder socks from amazon", crew],
  ["buy 24 pack AA batteries from amazon", alkaline],
  ["buy a pair of socks from amazon ple", crew],
  ["buy a pair of socks on amaz", crew],
])("'%s' finds the usual", (text, usual) => {
  expect(readOrder(text, ctx).product).toMatchObject(usual);
});

test.each(["new", "different", "other", "alternative", "alternatives"])("asking for '%s' socks shows the options, the usual among them, and selects none", (word) => {
  const text = `buy ${word} socks from amazon`;
  expect(readOrder(text, ctx)).toEqual({ item: `${word} socks`, quantity: "1", product: null });
  expect(optionsFor(text)).toMatchObject({ usual: { id: "crew-socks" }, products: [{ id: "crew-socks" }, { id: "wool-socks" }, { id: "ankle-socks" }] });
});

test.each(["wool socks", "car batteries", "AAA batteries", "D batteries", "kayak"])("'%s' is not the usual", (item) => {
  expect(readOrder(`buy ${item} from amazon`, ctx).product).toBeNull();
});

test("a draft answers only once the store carries the item, and with what the order will read", () => {
  for (const text of ["buy a kayak from amazon", "buy something from amazon", "buy a pair of soks", "buy", ""]) expect(draftOrder(text, ctx), text).toEqual({ fields: {} });
  for (const text of ["order 30 AA batteries from amazon", "get a desk lamp from amazon"]) expect(draftOrder(text, ctx), text).toEqual({ fields: readOrder(text, ctx) });
});

test("typing the example finds the usual once and keeps it to the last key", () => {
  const { text } = EXAMPLES.find(({ action }) => action === "buy_product") ?? { text: "" };
  const drafts = Array.from(text, (_, i) => draftOrder(text.slice(0, i + 1), ctx).fields);
  const first = drafts.findIndex(({ product }) => product !== undefined);
  expect(words(text.slice(0, first + 1)).at(-1)).toBe("pai");
  expect(drafts.slice(0, first)).toEqual(Array.from({ length: first }, () => ({})));
  for (const [i, fields] of drafts.slice(first).entries()) expect(fields, text.slice(0, first + i + 1)).toMatchObject({ product: crew, quantity: "1" });
});
