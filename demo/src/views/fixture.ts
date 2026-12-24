import type { Part, PartKind } from "@kevinxu-cmd/genui-kit";
import type { Generated } from "@kevinxu-cmd/genui-kit/react";

export const parts: { [K in PartKind]: Extract<Part, { kind: K }> } = {
  bars: {
    kind: "bars",
    title: "How far one case spreads",
    unit: "people infected",
    period: "no immunity",
    rows: [{ label: "Measles", low: 12, high: 18 }, { label: "Chickenpox", low: 10, high: 12 }, { label: "Smallpox", low: 5, high: 5 }, { label: "Flu", low: 1, high: 2 }],
    highlight: "Measles",
  },
  shares: {
    kind: "shares",
    title: "Electricity by source",
    unit: "percent of generation",
    period: "recent year",
    rows: [{ label: "Fossil fuels", share: 60 }, { label: "Hydropower", share: 14 }, { label: "Wind and solar", share: 13 }, { label: "Nuclear", share: 9 }],
  },
  compare: {
    kind: "compare",
    title: "Key traits of three databases",
    columns: ["Trait", "PostgreSQL", "MySQL", "SQLite"],
    rows: [["Architecture", "Client-server", "Client-server", "Embedded library"], ["Server process needed", "Yes", "Yes (one)", "No, it runs in the app"], ["Concurrent writers", "Many", "Many", "One at a time"], ["Typical use", "Complex apps, analytics", "Web apps, read-heavy loads", "Mobile, desktop, local storage"]],
  },
  line: {
    kind: "line",
    title: "World population",
    unit: "billion people",
    period: "1950 to 2020",
    x: ["1950", "1960", "1970", "1980", "1990", "2000", "2010", "2020"],
    series: [
      { label: "Asia", values: [1.4, 1.7, 2.1, 2.6, 3.2, 3.7, 4.2, 4.7] },
      { label: "Africa", values: [0.23, 0.28, 0.37, 0.48, 0.64, 0.82, 1.06, 1.36] },
      { label: "Europe", values: [0.55, 0.61, 0.66, 0.69, 0.72, 0.73, 0.74, 0.75] },
    ],
  },
  table: {
    kind: "table",
    title: "How each one spreads",
    columns: ["Disease", "Cause", "Route", "Vaccine"],
    rows: [["Measles", "Virus", "Airborne", "Yes"], ["Malaria", "Parasite", "Mosquito bites", "Yes, for children"], ["Cholera", "Bacterium", "Contaminated water", "Yes"]],
  },
  stats: {
    kind: "stats",
    title: "At a glance",
    period: "recent years",
    items: [{ label: "Tuberculosis deaths", value: "1.3 million", detail: "a year" }, { label: "Malaria deaths", value: "600,000", detail: "a year, mostly children under five" }],
  },
  timeline: {
    kind: "timeline",
    title: "Milestones",
    events: [{ when: "1796", what: "First smallpox vaccine", detail: "Edward Jenner tests cowpox." }, { when: "1980", what: "Smallpox eradicated", detail: "" }, { when: "2000s onward", what: "Wider access to treatment", detail: "Bed nets and combined drugs reach more people." }],
  },
  steps: {
    kind: "steps",
    title: "How an outbreak is contained",
    items: [{ label: "Find cases", detail: "Test people with symptoms." }, { label: "Trace contacts", detail: "Reach everyone they met." }, { label: "Protect others", detail: "" }],
  },
  text: { kind: "text", title: "Reading this", body: "How far a disease spreads depends on who is already immune." },
};

const long = "QuarterlyEpidemiology".repeat(3).slice(0, 60);
const LEAD = "Measles spreads further than any other disease here, and only smallpox has been wiped out.";
const LONGEST = "Measles spreads further than any other disease in the list, and smallpox is the only one that vaccination has wiped out.";
const sets: Record<string, Part[]> = {
  pair: [parts.bars, { ...parts.stats, items: [{ label: "Infectious disease deaths", value: "About 10 million", detail: "a year, roughly one in six worldwide" }] }, parts.table],
  matrix: [parts.compare, parts.shares, parts.text],
  building: [parts.table, parts.text],
  charts: [parts.bars, parts.line, parts.stats],
  lists: [parts.table, parts.timeline, parts.steps, parts.text],
  long: [
    { ...parts.bars, title: long, rows: [{ label: long, low: 1_234_567_890, high: 1_987_654_321 }, { label: "Zero", low: 0, high: 0 }], highlight: long },
    { ...parts.table, columns: ["One", "Two", "Three", "Four", "Five", "Six"], rows: [[long, long, "3", "4", "5", "6"]] },
    { ...parts.stats, items: [{ label: long, value: long, detail: long }] },
    { ...parts.compare, columns: ["Trait", long, long, long], rows: [[long, long, `Yes, ${long}`, "No"]] },
    { ...parts.shares, rows: [{ label: long, share: 99.95 }] },
  ],
  signed: [
    { ...parts.bars, title: "Winter lows", unit: "degrees Celsius", period: "January", rows: [{ label: "Yakutsk", low: -42, high: -38 }, { label: "Oslo", low: -7, high: 2 }, { label: "Cairo", low: 9, high: 9 }], highlight: "Yakutsk" },
    { ...parts.line, title: "Rainfall", unit: "millimetres", period: "this week", x: ["Mon", "Tue"], series: [{ label: "Oslo", values: [0, 0] }] },
  ],
};

export function viewFixture(name: string): Generated {
  const base: Generated = { id: "fixture", text: "create a visualization for infectious diseases", title: "Infectious diseases at a glance", lead: LEAD, parts: sets[name] ?? [parts.bars], status: "done", error: null };
  if (name === "building" || name === "cut") return { ...base, lead: "", parts: sets.building ?? [], status: name };
  if (name === "headline") return { ...base, lead: LONGEST, parts: sets.building ?? [] };
  if (name === "none") return { ...base, text: "thanks!", title: "", lead: "", parts: [], status: "none" };
  if (name === "unsupported") return { ...base, title: "", lead: "", parts: [], status: "cut", error: "unsupported" };
  return base;
}
