import { expect, test } from "vitest";
import { checkPart, checkView, VIEW_LIMITS } from "../../src/core";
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
  ["a chart with no period", { ...samples.line, period: "" }],
])("%s is refused", (_, part) => {
  expect(checkPart(part)).toBeNull();
});

test("text is trimmed, and cut with an ellipsis that never splits a character", () => {
  expect(checkPart({ ...samples.text, title: "  Hello  " })).toMatchObject({ title: "Hello" });
  const cut = checkPart({ ...samples.text, title: "🦠".repeat(VIEW_LIMITS.title + 5) });
  expect(cut).toMatchObject({ title: `${"🦠".repeat(VIEW_LIMITS.title - 1)}…` });
});

test("an empty table cell and an empty detail are allowed, because not every row has one", () => {
  expect(checkPart({ ...samples.table, rows: [["Measles", ""]] })).toMatchObject({ rows: [["Measles", ""]] });
  expect(checkPart({ ...samples.steps, items: [{ label: "Rest", detail: "" }] })).toMatchObject({ items: [{ label: "Rest", detail: "" }] });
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
  expect(checkView({ ...sampleView, title: "" })).toBeNull();
  expect(checkView({ ...sampleView, parts: [] })).toBeNull();
  expect(checkView({ ...sampleView, parts: many(VIEW_LIMITS.parts + 1, samples.text) })).toBeNull();
  expect(checkView({ ...sampleView, parts: [samples.text, { kind: "text" }] })).toBeNull();
  expect(checkView(null)).toBeNull();
});
