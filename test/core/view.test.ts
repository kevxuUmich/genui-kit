import { expect, test } from "vitest";
import { checkLead, checkPart, checkView, VIEW_LIMITS } from "../../src/core";
import { samples, sampleView } from "../fixtures/view";

const many = <T>(count: number, item: T): T[] => Array.from({ length: count }, () => item);

test.each(Object.values(samples))("a $kind part passes with only the keys it is made of", (part) => {
  expect(checkPart(part)).toEqual(part);
  expect(checkPart({ ...part, href: "https://example.com", html: "<b>hi</b>" })).toEqual(part);
});

test.each([
  ["something that is not an object", "bars"],
  ["a kind nothing draws", { ...samples.text, kind: "map" }],
  ["a kind every object inherits", { ...samples.text, kind: "constructor" }],
  ["a missing title", { ...samples.text, title: " " }],
  ["an empty list", { ...samples.bars, rows: [] }],
  ["too many rows", { ...samples.bars, rows: many(VIEW_LIMITS.rows + 1, samples.bars.rows[0]) }],
  ["too many columns", { ...samples.table, columns: many(VIEW_LIMITS.columns + 1, "A"), rows: [many(VIEW_LIMITS.columns + 1, "1")] }],
  ["too many points", { ...samples.line, x: many(VIEW_LIMITS.points + 1, "1"), series: [{ label: "A", values: many(VIEW_LIMITS.points + 1, 1) }] }],
  ["too many series", { ...samples.line, series: many(VIEW_LIMITS.series + 1, samples.line.series[0]) }],
  ["a row with a cell missing", { ...samples.table, rows: [["Measles"]] }],
  ["a series that does not cover its labels", { ...samples.line, series: [{ label: "A", values: [1] }] }],
  ["a line with one point", { ...samples.line, x: ["2000"], series: [{ label: "A", values: [1] }] }],
  ["a number that is not finite", { ...samples.bars, rows: [{ label: "A", low: Number.NaN, high: 2 }] }],
  ["a number written as text", { ...samples.bars, rows: [{ label: "A", low: "1", high: 2 }] }],
  ["a range that runs backwards", { ...samples.bars, rows: [{ label: "A", low: 3, high: 2 }] }],
  ["a chart with no unit", { ...samples.bars, unit: "" }],
  ["an amount with no quantity", { ...samples.amounts, items: [{ label: "Flour", amount: "", detail: "" }] }],
  ["an arrow with no end", { ...samples.flow, links: [{ from: "Search", answer: "", to: "", detail: "" }] }],
])("%s is refused", (_, part) => {
  expect(checkPart(part)).toBeNull();
});

test.each([
  ["names no row", "Cholera"],
  ["names two rows", "Flu"],
  ["is missing", undefined],
])("a highlight that %s lights nothing", (_, highlight) => {
  const rows = [{ label: "Measles", low: 12, high: 18 }, { label: "Flu", low: 1, high: 2 }, { label: "Flu", low: 3, high: 4 }];
  expect(checkPart({ ...samples.bars, rows, highlight })).toEqual({ ...samples.bars, rows, highlight: "" });
});

test("a highlight is matched once both it and its label are trimmed", () => {
  expect(checkPart({ ...samples.bars, rows: [{ label: " Measles ", low: 1, high: 1 }], highlight: "Measles  " })).toMatchObject({ highlight: "Measles" });
});

test("shares come back largest first, and only the four largest are kept", () => {
  const rows = [5, 40, 10, 30, 15].map((share) => ({ label: `S${String(share)}`, share }));
  expect(checkPart({ ...samples.shares, rows })).toMatchObject({ rows: [40, 30, 15, 10].map((share) => ({ label: `S${String(share)}`, share })) });
});

test.each([
  [[60, 41], "shares"],
  [[60, 42], "bars"],
  [[60, 0], undefined],
  [[60, -1], undefined],
])("shares of %j come back as %s", (all, kind) => {
  const rows = all.map((share, index) => ({ label: String(index), share }));
  expect(checkPart({ ...samples.shares, rows })?.kind).toBe(kind);
});

test("shares that add up to more than a whole keep every row as bars", () => {
  const { title, unit, period } = samples.shares;
  const rows = [61, 31, 10, 5, 4].map((share) => ({ label: `S${String(share)}`, share }));
  const bars = { kind: "bars", title, unit, period, rows: rows.map(({ label, share }) => ({ label, low: share, high: share })), highlight: "" };
  expect(checkPart({ ...samples.shares, rows })).toEqual(bars);
});

test.each([
  [["Factor", "Cat"], ["Lifespan", "12"], "table"],
  [["Factor", "Cat", "Dog"], ["Lifespan", "12", "10"], "compare"],
  [["Factor", "Cat", "Dog", "Fish"], ["Lifespan", "12", "10", "3"], "compare"],
  [["Factor", "Cat", "Dog", "Fish", "Bird"], ["Lifespan", "12", "10", "3", "8"], "table"],
])("a comparison under %j is drawn as a %s", (columns, row, kind) => {
  expect(checkPart({ ...samples.compare, columns, rows: [row] })).toEqual({ ...samples.compare, kind, columns, rows: [row] });
});

test.each(["table", "compare"] as const)("a %s whose heading row leaves out the corner still lines up", (kind) => {
  const { columns, rows } = samples.compare;
  const lined = { ...samples.compare, kind, columns: ["", ...columns.slice(1)] };
  expect(checkPart({ ...lined, columns: columns.slice(1), rows })).toEqual(lined);
  expect(checkPart(lined)).toEqual(lined);
  expect(checkPart({ ...lined, columns: ["Factor", "", "Dog"] })).toBeNull();
});

test("a chart of something that has no period, such as the size of the planets, is kept", () => {
  for (const part of [samples.bars, samples.line, samples.shares]) expect(checkPart({ ...part, period: "" })).toEqual({ ...part, period: "" });
});

test("stats need no period and no detail", () => {
  const part = { ...samples.stats, period: "", items: [{ label: "Cases", value: "10", detail: "" }] };
  expect(checkPart(part)).toEqual(part);
});

test("a step from a view made before steps had times still reads, with no time", () => {
  expect(checkPart({ ...samples.steps, items: [{ label: "Rest", detail: "" }] })).toEqual({ ...samples.steps, items: [{ label: "Rest", time: "", detail: "" }] });
});

test("a box in a flow is one box however its name is cased", () => {
  const [search, yes, no] = samples.flow.links;
  expect(checkPart({ ...samples.flow, links: [search, { ...yes, from: "close enough?" }, { ...no, from: " CLOSE ENOUGH? " }] })).toEqual(samples.flow);
});

test("a flow that cannot be laid out keeps every arrow, as a table", () => {
  const links = [{ from: "Hello", answer: "", to: "Reply", detail: "" }, { from: "Check", answer: "Valid", to: "Keys", detail: "Both agree" }];
  expect(checkPart({ ...samples.flow, links })).toEqual({ kind: "table", title: samples.flow.title, columns: ["From", "Answer", "To", "Detail"], rows: [["Hello", "", "Reply", ""], ["Check", "Valid", "Keys", "Both agree"]] });
});

test("a headline is kept whole or not at all", () => {
  expect(checkLead(` ${"a".repeat(VIEW_LIMITS.lead)} `)).toBe("a".repeat(VIEW_LIMITS.lead));
  for (const bad of ["a".repeat(VIEW_LIMITS.lead + 1), "  ", undefined, 4]) expect(checkLead(bad)).toBeNull();
});

const drawn = (...series: number[][]) => ({ ...samples.line, series: series.map((values, index) => ({ label: `Line ${String(index)}`, values })) });

test.each([
  "Private investment in AI has grown roughly fivefold since 2016.",
  "Electric car sales have grown more than twenty-fold since 2015.",
  "Sales are up 10-fold in a decade.",
  "Brazil produces about twice as much coffee as any other country.",
  "Jupiter is about eleven times wider than Earth.",
  "Jupiter is 11.2 times Earth's diameter.",
  "Shipments grew 5x by 2016.",
  "Cases have doubled since 2010.",
  "Cases halved in a decade.",
])("a multiple is not a headline over a chart: %s", (lead) => {
  for (const chart of [samples.line, samples.bars, samples.shares]) expect(checkLead(lead, [samples.text, chart])).toBeNull();
  expect(checkLead(lead, [samples.steps])).toBe(lead);
});

test.each([
  "Adults brush three times a day, and children less often.",
  "Most people water plants twice a week.",
  "Hard times followed the 2008 crash.",
  "Hospitals unfold their plans as cases rise.",
  "Asia generates 110 million tonnes of plastic waste a year.",
])("words that only look like a multiple stay: %s", (lead) => {
  expect(checkLead(lead, [samples.bars])).toBe(lead);
});

test("a headline says steadily only when a line under it never turns back", () => {
  const lead = "Home prices rose steadily from 2015.";
  expect(checkLead(lead, [drawn([400, 415, 410])])).toBeNull();
  expect(checkLead(lead, [drawn([280, 295, 295, 420])])).toBe(lead);
  expect(checkLead(lead, [drawn([16, 12, 7])])).toBe(lead);
  expect(checkLead(lead, [drawn([400, 415, 410], [1, 2, 3])])).toBe(lead);
  expect(checkLead(lead, [samples.bars])).toBe(lead);
  expect(checkLead("Home prices rose from 2015.", [drawn([400, 415, 410])])).toBe("Home prices rose from 2015.");
});

test("text is trimmed, and cut with an ellipsis that never splits a character", () => {
  expect(checkPart({ ...samples.text, title: "  Hello  " })).toMatchObject({ title: "Hello" });
  const cut = checkPart({ ...samples.text, title: "🦠".repeat(VIEW_LIMITS.title + 5) });
  expect(cut).toMatchObject({ title: `${"🦠".repeat(VIEW_LIMITS.title - 1)}…` });
});

test("an empty table cell and an empty detail are allowed, because not every row has one", () => {
  expect(checkPart({ ...samples.table, rows: [["Measles", ""]] })).toMatchObject({ rows: [["Measles", ""]] });
  expect(checkPart({ ...samples.steps, items: [{ label: "Rest", time: "", detail: "" }] })).toMatchObject({ items: [{ label: "Rest", time: "", detail: "" }] });
});

test("negative and equal amounts are kept", () => {
  const rows = [{ label: "Oslo", low: -4, high: -4 }, { label: "Cairo", low: 0, high: 0 }];
  expect(checkPart({ ...samples.bars, rows })).toMatchObject({ rows });
});

test("a kind in another case is the same kind", () => {
  expect(checkPart({ ...samples.text, kind: "Text" })).toEqual(samples.text);
});

test("a view needs a title and one to six parts, all of them good", () => {
  expect(checkView(sampleView)).toEqual(sampleView);
  expect(checkView({ title: "T", parts: [samples.text] })).toEqual({ title: "T", lead: "", parts: [samples.text] });
  expect(checkView({ ...sampleView, lead: "Measles spreads nine times further than flu." })).toEqual({ ...sampleView, lead: "" });
  expect(checkView({ ...sampleView, title: "" })).toBeNull();
  expect(checkView({ ...sampleView, parts: [] })).toBeNull();
  expect(checkView({ ...sampleView, parts: many(VIEW_LIMITS.parts + 1, samples.text) })).toBeNull();
  expect(checkView({ ...sampleView, parts: [samples.text, { kind: "text" }] })).toBeNull();
  expect(checkView(null)).toBeNull();
});
