import { expect, test } from "vitest";
import { arrange, type BarsPart, type Part, type StatsPart } from "../../src/core";
import { samples } from "../fixtures/view";

const { text, steps, table, line, timeline, compare, shares, amounts, flow } = samples;
const bars = (count: number, extra: Partial<BarsPart> = {}): BarsPart => ({
  ...samples.bars,
  rows: Array.from({ length: count }, (_, index) => ({ label: `Row ${"abcdefgh".charAt(index)}`, low: 90 - index, high: 90 - index })),
  highlight: "",
  ...extra,
});
const stats = (...items: [label: string, value: string, detail?: string][]): StatsPart => ({
  ...samples.stats,
  items: items.map(([label, value, detail = ""]) => ({ label, value, detail })),
});
const lines = (parts: Part[], building = false) => arrange({ lead: "", parts }, building);
const kinds = (rows: Part[][]) => rows.map((row) => row.map(({ kind }) => kind).join("|"));

test.each([
  [[bars(6), stats(["Cases", "4"])], ["bars|stats"]],
  [[bars(7), stats(["Cases", "4"])], ["bars", "stats"]],
  [[text, steps, shares], ["text|steps", "shares"]],
  [[text, table, steps, stats(["Cases", "4"])], ["text", "table", "steps|stats"]],
  [[compare, line, timeline, table], ["compare", "line", "timeline", "table"]],
  [[amounts, steps, text], ["amounts|steps", "text"]],
  [[flow, steps, text], ["flow", "steps|text"]],
  [[steps, steps, steps], ["steps|steps|steps"]],
  [[steps, steps, steps, steps, steps], ["steps|steps|steps", "steps|steps"]],
  [[steps, steps, text], ["steps|steps", "text"]],
  [[steps, steps, table], ["steps|steps", "table"]],
  [[amounts, steps, steps, steps], ["amounts|steps", "steps|steps"]],
  [[], []],
])("small neighbors share a line, and nothing else does", (parts, expected) => {
  expect(kinds(lines(parts))).toEqual(expected);
});

test("while the view builds, a small part waits for the part after it", () => {
  expect(kinds(lines([table, text], true))).toEqual(["table"]);
  expect(kinds(lines([table, text, steps], true))).toEqual(["table", "text|steps"]);
  expect(kinds(lines([table, text, table], true))).toEqual(["table", "text", "table"]);
  expect(kinds(lines([table, text]))).toEqual(["table", "text"]);
});

test("while the view builds, days wait for the days after them, and amounts wait only for their steps", () => {
  expect(kinds(lines([steps, steps], true))).toEqual([]);
  expect(kinds(lines([steps, steps, steps], true))).toEqual(["steps|steps|steps"]);
  expect(kinds(lines([steps, steps, table], true))).toEqual(["steps|steps", "table"]);
  expect(kinds(lines([amounts, steps], true))).toEqual(["amounts|steps"]);
});

test("nothing already drawn changes as more parts arrive", () => {
  const all: Part[] = [stats(["Cholera", "4"]), bars(3), text, { ...shares, rows: [{ label: "Cholera", share: 9 }] }, stats(["Row a", "90"]), compare, steps, steps, line, bars(3), amounts, steps, steps, steps, steps, flow, text, table];
  for (const part of all) {
    const at = all.indexOf(part);
    const parts = [...all.slice(at), ...all.slice(0, at)];
    const whole = lines(parts);
    parts.forEach((_, index) => {
      const early = lines(parts.slice(0, index), true);
      expect(whole.slice(0, early.length)).toEqual(early);
    });
  }
});

const deaths = bars(0, { rows: [{ label: "Tuberculosis", low: 1.3, high: 1.3 }, { label: "Malaria", low: 0.6, high: 0.6 }, { label: "Measles", low: 12, high: 18 }, { label: "Fossil fuels", low: 60, high: 60 }] });

test.each([
  ["the same figure", ["Tuberculosis deaths", "About 1.3 million"]],
  ["the name as the value", ["Leading killer", "Tuberculosis", "1.3 million deaths a year"]],
  ["the figure written in full", ["Malaria deaths", "600,000"]],
  ["the figure written with points", ["Malaria deaths", "600.000"]],
  ["either end of a range", ["Measles spread", "18 people"]],
  ["a figure that nearly agrees", ["Tuberculosis deaths", "about 1.2 million"]],
  ["part of its name", ["Fossil share", "60%"]],
  ["no figure of its own", ["Leading killer", "Tuberculosis", "the largest single cause"]],
])("a stat is dropped when a chart shows its name with %s", (_, item) => {
  const kept: [string, string] = ["All deaths", "10 million"];
  for (const parts of [[deaths, stats(item as [string, string], kept)], [stats(item as [string, string], kept), deaths]]) {
    expect(lines(parts).flat()).toContainEqual(stats(kept));
  }
});

test.each([
  ["another figure for a charted name", ["Tuberculosis cases", "10.8 million"]],
  ["a charted figure for another name", ["Cholera deaths", "1.3 million"]],
  ["a new figure for a name the chart shows", ["Largest", "Tuberculosis", "11 times cholera"]],
  ["a percent with the same digits", ["Malaria deaths under five", "60%"]],
  ["a name inside a longer word", ["Antimalarial doses", "0.6 million"]],
])("a stat is kept when it gives %s", (_, item) => {
  const part = stats(item as [string, string, string?]);
  expect(lines([deaths, part]).flat()).toContainEqual(part);
});

test("a stat is dropped for a share or a point on a line too", () => {
  expect(kinds(lines([shares, stats(["Hydropower", "14%"])]))).toEqual(["shares"]);
  expect(kinds(lines([line, stats(["Measles in 2020", "7.5 million"])]))).toEqual(["line"]);
});

test("a stat is dropped when the matrix holds its figure under the same name", () => {
  const cats: [string, string] = ["Cat lifespan", "12 to 18 years"];
  expect(kinds(lines([compare, stats(cats)]))).toEqual(["compare"]);
  expect(kinds(lines([stats(cats), compare]))).toEqual(["compare"]);
  expect(kinds(lines([compare, stats(["Lifespan of a dog", "10 to 13 years"])]))).toEqual(["compare"]);
  expect(kinds(lines([compare, stats(["Years of study", "12 to 18 years"]), text]))).toEqual(["compare", "stats|text"]);
  expect(kinds(lines([compare, stats(["Cat naps", "No"]), text]))).toEqual(["compare", "stats|text"]);
});

test("a chart whose rows an earlier chart already shows is dropped", () => {
  const same = bars(0, { rows: shares.rows.map(({ label, share }) => ({ label, low: share, high: share })) });
  expect(kinds(lines([shares, same]))).toEqual(["shares"]);
  expect(kinds(lines([same, shares, text]))).toEqual(["bars|text"]);
  const more = { ...same, rows: [...same.rows, { label: "Nuclear", low: 9, high: 9 }] };
  expect(kinds(lines([shares, more]))).toEqual(["shares|bars"]);
});

test("bars are drawn largest first", () => {
  const rows = [{ label: "HIV", low: 0.6, high: 0.6 }, { label: "Tuberculosis", low: 1.3, high: 1.3 }, { label: "Malaria", low: 0.6, high: 0.7 }];
  const [[drawn] = []] = lines([bars(0, { rows })]);
  expect(drawn).toMatchObject({ rows: [rows[1], rows[2], rows[0]] });
  expect(rows[0]?.label).toBe("HIV");
});

test("bars that count through ages or years keep their order", () => {
  const rows = ["Newborns (0 to 3 months)", "Toddlers (1 to 2 years)", "Teens (13 to 18 years)"].map((label, index) => ({ label, low: index, high: index }));
  expect(lines([bars(0, { rows })])).toEqual([[bars(0, { rows })]]);
});

test("bars that each start with a number are put in number order", () => {
  const row = (label: string) => ({ label, low: 1, high: 1 });
  const [[drawn] = []] = lines([bars(0, { rows: ["1980s", "990s", "1,000s", "1970s"].map(row) })]);
  expect(drawn).toMatchObject({ rows: ["990s", "1,000s", "1970s", "1980s"].map(row) });
});

test.each([
  ["years", ["1980", "1882", "May 1921"], ["1882", "May 1921", "1980"]],
  ["days of one year", ["20 July 1969", "4 October 1957", "24 July 1969"], ["4 October 1957", "20 July 1969", "24 July 1969"]],
  ["spans and decades", ["2000s onward", "1914 to 1918", "1796"], ["1796", "1914 to 1918", "2000s onward"]],
  ["events without a year", ["Week 2", "Week 1"], ["Week 2", "Week 1"]],
  ["years before our era", ["3000 BC", "2560 BC", "1200"], ["3000 BC", "2560 BC", "1200"]],
])("a timeline of %s is drawn in order when the order is certain", (_, written, drawn) => {
  const timeline = (when: string[]): Part => ({ kind: "timeline", title: "Milestones", events: when.map((one) => ({ when: one, what: "It happened", detail: "" })) });
  expect(lines([timeline(written)])).toEqual([[timeline(drawn)]]);
});

const litBy = (lead: string, highlight: string, building = false) => {
  const part = bars(0, { rows: [{ label: highlight, low: 1, high: 1 }, { label: "Other things", low: 2, high: 2 }], highlight });
  const [[drawn] = []] = arrange({ lead, parts: [part, table] }, building);
  return drawn?.kind === "bars" ? drawn.highlight : null;
};

test.each([
  ["Lower respiratory infections", "Respiratory infections cause the most deaths."],
  ["Dog", "Dogs cost more than cats."],
  ["iPhone (base model)", "iPhones cost more on average."],
  ["1980s", "The 1980s added the most people."],
])("%s stays lit under a headline that names it", (highlight, lead) => {
  expect(litBy(lead, highlight)).toBe(highlight);
});

test.each([
  ["Carbon dioxide", "Nitrogen and oxygen make up most of dry air."],
  ["Car", "Carbon is everywhere."],
  ["Hydropower", ""],
])("%s is lit while the view builds, and not once the headline leaves it out", (highlight, lead) => {
  expect(litBy("", highlight, true)).toBe(highlight);
  expect(litBy(lead, highlight)).toBe("");
});
