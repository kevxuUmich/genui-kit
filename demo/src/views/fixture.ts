import type { Part, PartKind } from "genui-kit";
import type { Generated } from "genui-kit/react";

export const parts: { [K in PartKind]: Extract<Part, { kind: K }> } = {
  bars: {
    kind: "bars",
    title: "How far one case spreads",
    unit: "people infected",
    period: "no immunity",
    rows: [{ label: "Measles", low: 12, high: 18 }, { label: "Chickenpox", low: 10, high: 12 }, { label: "Smallpox", low: 5, high: 5 }, { label: "Flu", low: 1, high: 2 }],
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
    items: [{ label: "Tuberculosis deaths", value: "1.3 million", unit: "a year" }, { label: "Malaria deaths", value: "600,000", unit: "a year" }],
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
const sets: Record<string, Part[]> = {
  charts: [parts.bars, parts.line, parts.stats],
  lists: [parts.table, parts.timeline, parts.steps, parts.text],
  long: [
    { ...parts.bars, title: long, rows: [{ label: long, low: 1_234_567_890, high: 1_987_654_321 }, { label: "Zero", low: 0, high: 0 }] },
    { ...parts.table, columns: ["One", "Two", "Three", "Four", "Five", "Six"], rows: [[long, long, "3", "4", "5", "6"]] },
    { ...parts.stats, items: [{ label: long, value: long, unit: long }] },
  ],
  signed: [
    { ...parts.bars, title: "Winter lows", unit: "degrees Celsius", period: "January", rows: [{ label: "Yakutsk", low: -42, high: -38 }, { label: "Oslo", low: -7, high: 2 }, { label: "Cairo", low: 9, high: 9 }] },
    { ...parts.line, title: "Rainfall", unit: "millimetres", period: "this week", x: ["Mon", "Tue"], series: [{ label: "Oslo", values: [0, 0] }] },
  ],
};

export function viewFixture(name: string): Generated {
  const base: Generated = { id: "fixture", text: "create a visualization for infectious diseases", title: "Infectious diseases at a glance", parts: sets[name] ?? [parts.bars], status: "done", error: null };
  if (name === "building" || name === "cut") return { ...base, status: name };
  if (name === "none") return { ...base, text: "thanks!", title: "", parts: [], status: "none" };
  if (name === "unsupported") return { ...base, title: "", parts: [], status: "cut", error: "unsupported" };
  return base;
}
