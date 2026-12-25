import { expect, test } from "vitest";
import {
  checkAllowance, covers, draftAllowance, fits, usedOf,
  type ActionSpec, type Allowance, type AllowanceDraft, type Effects, type GenuiConfig, type Use,
} from "../../src/core";

const DAY = 86_400_000;
const now = new Date("2026-12-24T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
const socks = { id: "socks-6", label: "Crew socks, 6 pairs" };
const priya = { id: "priya", label: "Priya" };
const draft: AllowanceDraft = { action: "reorder", to: [priya], item: socks, money: { currency: "USD", each: 20, total: 60 }, times: 10, days: 30 };
const allowance: Allowance = { ...draft, id: "limit", grantedAt: ago(DAY) };
const use = (over: Partial<Use> = {}): Use => ({ allowance, key: "key", amount: 10, at: ago(DAY), ...over });
const spec: ActionSpec = { label: "Reorder", criterion: "Reordering", examples: [], fields: {}, effects: () => ({}) };
const config: GenuiConfig = {
  question: "", none: "",
  actions: { reorder: spec, trade: { ...spec, alwaysAsk: true }, plain: { label: "Plain", criterion: "Plain", examples: [], fields: {} } },
};

test.each<[string, string, number]>([
  ["now", ago(0), 1],
  ["a millisecond inside the window", ago(30 * DAY - 1), 1],
  ["exactly as old as the window", ago(30 * DAY), 0],
  ["older than the window", ago(31 * DAY), 0],
  ["in the future", ago(-400 * DAY), 1],
  ["at no readable time", "yesterday", 1],
  ["at an empty time", "", 1],
])("a use %s counts %#", (_, at, times) => {
  expect(usedOf(allowance, [use({ at })], now)).toEqual({ times, amount: times * 10 });
});

test("uses add up without floating point drift, for this limit alone", () => {
  const other = use({ allowance: { ...allowance, id: "other" }, amount: 50 });
  expect(usedOf(allowance, [use({ amount: 0.1 }), other, use({ amount: 0.2 })], now)).toEqual({ times: 2, amount: 0.3 });
  expect(usedOf(allowance, [], now)).toEqual({ times: 0, amount: 0 });
  expect(usedOf(allowance, [use({ at: ago(400 * DAY) })], new Date(NaN)).times).toBe(1);
});

test.each([-50, NaN, Infinity, null, undefined, "10"])("a stored amount of %s never frees any of the total", (amount) => {
  const used = usedOf(allowance, [use(), use({ amount: amount as never })], now);
  expect(used.times).toBe(2);
  expect(fits(allowance, used, 0.01)).toBe("total");
});

test.each<[string, number, number, number, number, ReturnType<typeof fits>]>([
  ["exactly the total", 40, 20, 60, 0, "held"],
  ["a cent over the total", 40.01, 20, 60, 0, "total"],
  ["a floating point sum that is the total", 0.1, 0.2, 0.3, 0, "held"],
  ["a floating point sum over the total", 0.1, 0.21, 0.3, 0, "total"],
  ["the last run", 0, 1, 60, 9, "held"],
  ["one run too many", 0, 0, 60, 10, "times"],
  ["a free run once the total is gone", 60, 0, 60, 0, "held"],
  ["a price that is not a number", 0, NaN, 60, 0, "total"],
  ["an infinite price", 0, Infinity, 60, 0, "total"],
  ["a negative price", 60, -20, 60, 0, "total"],
  ["a used amount that is not a number", NaN, 1, 60, 0, "total"],
  ["a used count that is not a number", 0, 1, 60, NaN, "times"],
  ["a total that is not a number", 0, 1, NaN, 0, "total"],
])("fits: %s", (_, amount, next, total, times, answer) => {
  expect(fits({ ...allowance, money: { currency: "USD", each: 20, total } }, { times, amount }, next)).toBe(answer);
});

test("a limit with no money holds free runs only", () => {
  const social = { ...allowance, money: null };
  expect(fits(social, { times: 0, amount: 0 }, 0)).toBe("held");
  expect(fits(social, { times: 0, amount: 0 }, 0.01)).toBe("total");
  expect(fits({ ...social, times: NaN }, { times: 0, amount: 0 }, 0)).toBe("times");
});

test("every offer covers the call it came from, can be granted, and holds the first run", () => {
  const amounts = [0, 0.01, 4.99, 5, 5.01, 0.1 + 0.2, 16.99, 20, 20.000000000000004, 1999.99, 1e9];
  const calls: Effects[] = [{ reaches: [priya] }, { item: socks }, {}, ...amounts.map((amount) => ({ money: { amount, currency: "USD" }, item: socks, reaches: [priya] }))];
  for (const effects of calls) {
    const offer = draftAllowance(spec, "reorder", effects);
    if (!offer) throw new Error(`No offer for ${JSON.stringify(effects)}`);
    expect(checkAllowance(config, offer)).toEqual(offer);
    const granted = { ...offer, id: "new", grantedAt: ago(0) };
    expect(covers(granted, "reorder", effects)).toBe(true);
    expect(fits(granted, { times: 0, amount: 0 }, effects.money?.amount ?? 0)).toBe("held");
  }
});

test.each([[16.99, 20, 60], [20, 20, 60], [20.000000000000004, 20, 60], [20.01, 25, 75], [0, 5, 15]])("a price of %d offers %d each and %d in total", (amount, each, total) => {
  expect(draftAllowance(spec, "reorder", { money: { amount, currency: "USD" }, item: socks }))
    .toEqual({ action: "reorder", to: [], item: socks, money: { currency: "USD", each, total }, times: 10, days: 30 });
});

test("nothing is offered when no limit is needed, allowed or possible", () => {
  const money = (amount: number) => ({ money: { amount, currency: "USD" } });
  expect(draftAllowance(undefined, "reorder", money(5))).toBeNull();
  expect(draftAllowance({ ...spec, alwaysAsk: true }, "reorder", money(5))).toBeNull();
  expect(draftAllowance({ ...spec, undo: "binding" }, "reorder", {})).toBeNull();
  for (const effects of [null, money(NaN), money(-5), money(1e308)]) expect(draftAllowance(spec, "reorder", effects)).toBeNull();
  expect(draftAllowance(spec, "reorder", { reaches: Array.from({ length: 51 }, (_, i) => ({ id: String(i), label: "P" })) })).toBeNull();
});

const cap = (over: object) => ({ money: { currency: "USD", each: 20, total: 60, ...over } });
test.each<[string, object]>([
  ...["trade", "plain", "missing", "__proto__", "constructor", "toString"].map((action): [string, object] => [`action ${action}`, { action }]),
  ...[0, -1, 0.5, 1.5, 1001, 1e300, NaN, Infinity, "10", null, undefined].map((times): [string, object] => [`times ${String(times)}`, { times }]),
  ...[0, -1, 0.5, 30.5, 367, 1e300, NaN, Infinity, "30", null, undefined].map((days): [string, object] => [`days ${String(days)}`, { days }]),
  ...[0, -1, 61, NaN, Infinity, "20", null].map((each): [string, object] => [`each ${String(each)}`, cap({ each })]),
  ...[0, 19.99, NaN, Infinity, "60", null].map((total): [string, object] => [`total ${String(total)}`, cap({ total })]),
  ...["usd", "", ["USD"], null].map((currency): [string, object] => [`currency ${JSON.stringify(currency)}`, cap({ currency })]),
  ...[undefined, 20, "USD"].map((money): [string, object] => [`money ${String(money)}`, { money }]),
  ...[undefined, "", {}, [], { id: "x" }].map((item): [string, object] => [`item ${JSON.stringify(item)}`, { item }]),
  ...[undefined, null, "", "priya", { length: 0 }, [null], [{ id: "", label: "" }], Array.from({ length: 51 }, () => priya)].map((to): [string, object] => [`to ${JSON.stringify([to]).slice(0, 40)}`, { to }]),
])("a limit that is not sound is refused: %s", (_, over) => {
  expect(checkAllowance(config, { ...draft, ...over })).toBeNull();
});

test("a sound limit is kept at its edges, and nothing extra survives", () => {
  for (const edge of [{ times: 1, days: 1 }, { times: 1000, days: 366 }, { item: null, money: null, to: [] }, cap({ each: 60 }), { to: Array.from({ length: 50 }, () => priya) }]) {
    expect(checkAllowance(config, { ...draft, ...edge })).toEqual({ ...draft, ...edge });
  }
  const extra = { id: "mine", grantedAt: "never", used: 0 };
  const padded = { ...draft, ...extra, to: [{ ...priya, extra }], item: { ...socks, extra }, money: { currency: "USD", each: 20, total: 60, extra } };
  expect(checkAllowance(config, padded)).toEqual(draft);
  for (const nothing of [null, undefined, "reorder"]) expect(checkAllowance(config, nothing as never)).toBeNull();
});
