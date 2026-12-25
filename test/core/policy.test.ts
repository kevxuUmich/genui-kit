import { expect, test } from "vitest";
import {
  checkEffects, covers, effectsOf, invalidFields, judge,
  type ActionSpec, type Allowance, type Effects, type GenuiConfig, type JsonObject, type Reason,
} from "../../src/core";

const socks = { id: "socks-6", label: "Crew socks, 6 pairs" };
const boots = { id: "boots", label: "Boots" };
const priya = { id: "priya", label: "Priya" };
const zed = { id: "zed", label: "Zed" };
const usd = (amount: number) => ({ amount, currency: "USD" });
const effects = (): Effects => ({ money: usd(16.99), item: socks });
const bare: ActionSpec = {
  label: "Reorder", criterion: "Reordering", examples: [], undo: "binding",
  fields: { item: { label: "Item", kind: "text", required: true }, note: { label: "Note", kind: "text" } },
};
const undoable: ActionSpec = { ...bare, effects };
const spec: ActionSpec = { label: bare.label, criterion: bare.criterion, examples: [], fields: bare.fields, effects };
const fields = { item: "socks" };
const limit = (over: Partial<Allowance> = {}): Allowance => ({
  id: "limit", grantedAt: "2026-12-01T00:00:00Z", action: "reorder", to: [], item: socks,
  money: { currency: "USD", each: 20, total: 60 }, times: 10, days: 30, ...over,
});
const ask = (over: Partial<Parameters<typeof judge>[0]> = {}) =>
  judge({ spec, action: "reorder", fields, effects: effects(), allowances: [], ...over });
const stops = (...reasons: Reason[]) => ({ act: "ask", reasons });
const money = (amount: number): Reason => ({ kind: "money", money: usd(amount) });
const irreversible: Reason = { kind: "irreversible" };

test.each<[string, Partial<Parameters<typeof judge>[0]>, ReturnType<typeof judge> | ReturnType<typeof stops>]>([
  ["an unknown action", { spec: undefined, allowances: [limit()] }, stops({ kind: "undescribed" })],
  ["effects the app could not read", { spec: undoable, effects: null, allowances: [limit()] }, stops({ kind: "undescribed" })],
  ["a missing field, even inside a limit", { fields: {}, allowances: [limit()] }, stops({ kind: "incomplete", fields: ["item"] })],
  ["an invalid and an unknown field", { fields: { item: 4, extra: 1 }, effects: null }, stops({ kind: "incomplete", fields: ["item", "extra"] })],
  ["alwaysAsk on a private, reversible action", { spec: { ...undoable, alwaysAsk: true }, effects: {} }, stops({ kind: "always_asks" })],
  ["alwaysAsk inside a limit", { spec: { ...undoable, alwaysAsk: true }, allowances: [limit()] }, stops({ kind: "always_asks" }, money(16.99))],
  ["private and undoable", { spec: undoable, effects: {} }, { act: "run", under: null }],
  ["private and changing nothing", { spec: { ...spec, undo: "not_needed" }, effects: { item: socks, reaches: [] } }, { act: "run", under: null }],
  ["private without undo", { effects: {} }, stops(irreversible)],
  ["money, even when it can be undone", { spec: undoable }, stops(money(16.99))],
  ["a price of zero", { spec: undoable, effects: { money: usd(0) } }, stops(money(0))],
  ["other people", { spec: undoable, effects: { reaches: [priya] } }, stops({ kind: "social", reaches: [priya] })],
  ["every reason at once", { effects: { money: usd(5), reaches: [priya] } }, stops(money(5), { kind: "social", reaches: [priya] }, irreversible)],
  ["inside a limit", { allowances: [limit()] }, { act: "run", under: limit() }],
  ["over the cap for each", { effects: { money: usd(20.01), item: socks }, allowances: [limit()] },
    stops({ kind: "over_limit", by: "each", allowance: limit() }, money(20.01), irreversible)],
  ["a later limit that covers", { allowances: [limit({ id: "small", money: { currency: "USD", each: 5, total: 5 } }), limit()] }, { act: "run", under: limit() }],
  ["a limit out of scope is not named", { allowances: [limit({ item: boots })] }, stops(money(16.99), irreversible)],
])("the rule: %s", (_, question, verdict) => {
  expect(ask(question)).toEqual(verdict);
});

test.each<[string, Partial<Allowance>, Effects, boolean]>([
  ["exactly the cap for each", {}, { money: usd(20), item: socks }, true],
  ["a price whose floating point sum is the cap", { money: { currency: "USD", each: 0.3, total: 1 } }, { money: usd(0.1 + 0.2), item: socks }, true],
  ["a cent over the cap", {}, { money: usd(20.01), item: socks }, false],
  ["another currency", {}, { money: { amount: 1, currency: "EUR" }, item: socks }, false],
  ["another action", { action: "buy" }, effects(), false],
  ["another item", {}, { money: usd(1), item: boots }, false],
  ["no item where the limit names one", {}, { money: usd(1) }, false],
  ["an item the limit never named", { item: null }, effects(), false],
  ["money the limit never named", { money: null }, effects(), false],
  ["free money the limit never named", { money: null }, { money: usd(0), item: socks }, false],
  ["a price that went missing", {}, { item: socks }, false],
  ["everyone allowed", { to: [priya, zed] }, { ...effects(), reaches: [zed] }, true],
  ["one of two people allowed", { to: [priya] }, { ...effects(), reaches: [priya, zed] }, false],
  ["someone where the limit allows nobody", {}, { ...effects(), reaches: [priya] }, false],
  ["a label that matches but an id that does not", { to: [priya] }, { ...effects(), reaches: [{ id: "x", label: "Priya" }] }, false],
])("a limit against %s", (_, over, wanted, covered) => {
  expect(covers(limit(over), "reorder", wanted)).toBe(covered);
  expect(ask({ effects: wanted, allowances: [limit(over)] }).act).toBe(covered ? "run" : "ask");
});

class Record7 {
  get money() { return usd(5); }
}
const malformed: [string, unknown][] = [
  ...[NaN, Infinity, -Infinity, -1, -0.01, "5", null, undefined, 5n].map((amount): [string, unknown] => [`amount ${String(amount)}`, { money: { amount, currency: "USD" } }]),
  ...["usd", "US", "USDT", "", " USD", "USD\n", ["USD"], null, undefined].map((currency): [string, unknown] => [`currency ${JSON.stringify(currency)}`, { money: { amount: 5, currency } }]),
  ...[null, undefined, "$5", 5, []].map((value): [string, unknown] => [`money ${JSON.stringify(value)}`, { money: value }]),
  ...[null, undefined, "priya", {}, priya, [null], [undefined], new Array(1), ["priya"], [{ id: "priya" }], [{ id: " ", label: "P" }], [priya, { id: 4, label: "P" }]]
    .map((value): [string, unknown] => [`reaches ${JSON.stringify(value)}`, { reaches: value }]),
  ...[null, undefined, "socks", [], { id: "", label: "" }, { id: "x".repeat(201), label: "x" }].map((value): [string, unknown] => [`item ${JSON.stringify(value)}`, { item: value }]),
  ["null", null], ["undefined", undefined], ["a string", "none"], ["an array", []], ["a promise", Promise.resolve(effects())], ["a map", new Map()],
  ["a class instance", new Record7()], ["a lookup error", { error: "not found" }], ["a misspelled key", { mony: usd(5) }], ["money at the top level", usd(5)],
  ["a prototype key", JSON.parse('{"__proto__":{"money":1}}')], ["a constructor key", { constructor: 1 }],
  ["a getter that throws", { get money() { throw new Error("no price"); } }],
];

test.each(malformed)("malformed effects always ask: %s", (_, value) => {
  const wanted = value as Effects;
  expect(checkEffects(wanted)).toBeNull();
  expect(effectsOf({ ...spec, effects: () => wanted }, fields)).toBeNull();
  const wide = limit({ item: null, to: [priya, zed] });
  expect(ask({ spec: undoable, effects: wanted, allowances: [wide, { ...wide, money: null }] })).toEqual(stops({ kind: "undescribed" }));
  expect(covers(wide, "reorder", wanted)).toBe(false);
});

test("sound effects come back with nothing the app did not mean to send", () => {
  expect(checkEffects({})).toEqual({});
  const person = { ...priya, detail: "priya@acme.com", value: { phone: "555" } };
  expect(checkEffects({ money: { ...usd(0.5), cost: 1 } as never, reaches: [person], item: { ...socks, sku: 1 } as never }))
    .toEqual({ money: usd(0.5), reaches: [priya], item: socks });
  expect(checkEffects({ reaches: [] })).toEqual({ reaches: [] });
});

test("an action with no effects, or effects that throw, is undescribed", () => {
  const broken: ActionSpec = { ...undoable, effects: () => { throw new Error("no price"); } };
  for (const each of [undefined, bare, broken]) expect(effectsOf(each, fields)).toBeNull();
  expect(effectsOf(spec, fields)).toEqual(effects());
});

test.each(["__proto__", "constructor", "toString", "hasOwnProperty"])("the inherited name %s is neither an action nor a field", (name) => {
  const config: GenuiConfig = { question: "", none: "", actions: { reorder: undoable } };
  const inherited = config.actions[name];
  expect(effectsOf(inherited, {})).toBeNull();
  expect(ask({ spec: inherited, action: name, fields: {}, effects: {}, allowances: [limit({ action: name })] })).toEqual(stops({ kind: "undescribed" }));
  const sent = JSON.parse(`{"item":"socks","${name}":1}`) as JsonObject;
  expect(invalidFields(spec, sent)).toEqual([name]);
  const named: ActionSpec = { ...spec, fields: Object.fromEntries([[name, { label: "Name", kind: "parsed", required: true }]]) };
  expect(invalidFields(named, {})).toEqual([name]);
});

test("a setting outside the types never lets an action run", () => {
  for (const undo of [false, null, "none", ""]) expect(ask({ spec: { ...spec, undo: undo as never }, effects: {} })).toEqual(stops(irreversible));
  expect(ask({ spec: { ...undoable, alwaysAsk: "yes" as never }, effects: {}, allowances: [limit()] })).toEqual(stops({ kind: "always_asks" }));
});
