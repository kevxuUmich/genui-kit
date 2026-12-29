import type { FlowPart, LinePart, Part, PartKind, StepsPart, TimelinePart } from "@kevinxu-cmd/genui-kit";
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
    items: [{ label: "Find cases", time: "", detail: "Test people with symptoms." }, { label: "Trace contacts", time: "", detail: "Reach everyone they met." }, { label: "Protect others", time: "", detail: "" }],
  },
  amounts: {
    kind: "amounts",
    title: "Ingredients",
    items: [{ label: "All-purpose flour", amount: "200 g", detail: "sifted" }, { label: "Sugar", amount: "200 g", detail: "" }, { label: "Butter", amount: "115 g", detail: "softened" }, { label: "Eggs", amount: "2", detail: "at room temperature" }, { label: "Milk", amount: "120 ml", detail: "" }, { label: "Baking powder", amount: "2 tsp", detail: "" }],
  },
  flow: {
    kind: "flow",
    title: "What happens to each question",
    links: [
      { from: "Question arrives", answer: "", to: "Embed it", detail: "Turn the words into numbers" },
      { from: "Embed it", answer: "", to: "Close enough?", detail: "Compare with stored questions" },
      { from: "Close enough?", answer: "Yes", to: "Reuse the answer", detail: "No model call" },
      { from: "Close enough?", answer: "No", to: "Ask the model", detail: "Pay for a new answer" },
      { from: "Ask the model", answer: "", to: "Store the answer", detail: "Ready for the next question" },
    ],
  },
  text: { kind: "text", title: "Reading this", body: "How far a disease spreads depends on who is already immune." },
};

const BAKING: StepsPart = {
  kind: "steps",
  title: "Method",
  items: [{ label: "Heat the oven", time: "10 min", detail: "Set it to 180 C and grease a 20 cm tin." }, { label: "Cream butter and sugar", time: "5 min", detail: "Beat until pale and fluffy." }, { label: "Mix the batter", time: "8 min", detail: "Add the eggs one at a time, then the flour and milk." }, { label: "Bake", time: "35 min", detail: "A skewer should come out clean." }, { label: "Cool", time: "15 min", detail: "Leave it in the tin, then turn it out." }],
};
const LOOP: FlowPart = {
  kind: "flow",
  title: "How a thermostat holds a temperature",
  links: [
    { from: "Read the room", answer: "", to: "Colder than set?", detail: "Compare with the setting" },
    { from: "Colder than set?", answer: "Yes", to: "Heater on", detail: "Warm air raises the reading" },
    { from: "Colder than set?", answer: "No", to: "Heater off", detail: "The room slowly cools" },
    { from: "Heater on", answer: "", to: "Read the room", detail: "" },
    { from: "Heater off", answer: "", to: "Read the room", detail: "" },
  ],
};
const WIDE: FlowPart = {
  kind: "flow",
  title: "Where a refund request goes",
  links: [
    { from: "Request arrives", answer: "", to: "How much is it?", detail: "Read the order and the reason" },
    { from: "How much is it?", answer: "Under 50 dollars", to: "Refund at once", detail: "No review" },
    { from: "How much is it?", answer: "50 to 500 dollars", to: "Agent reviews it", detail: "Within one working day" },
    { from: "How much is it?", answer: "Over 500 dollars", to: "Manager reviews it", detail: "Within three working days" },
    { from: "Agent reviews it", answer: "", to: "Tell the customer", detail: "Say what was decided and why" },
    { from: "Manager reviews it", answer: "", to: "Tell the customer", detail: "" },
  ],
};
const DAYS: StepsPart[] = [
  { kind: "steps", title: "Day 1: Eastern temples", items: [{ label: "Kiyomizu-dera", time: "2 h", detail: "Go early, before the crowds." }, { label: "Sannenzaka lanes", time: "1 h 30 min", detail: "Tea and pottery shops." }, { label: "Gion at dusk", time: "2 h", detail: "" }] },
  { kind: "steps", title: "Day 2: Arashiyama", items: [{ label: "Bamboo grove", time: "1 h", detail: "Quietest before 8 am." }, { label: "Tenryu-ji garden", time: "1 h 30 min", detail: "" }, { label: "Monkey park", time: "2 h", detail: "A steep 20 minute climb." }] },
  { kind: "steps", title: "Day 3: Shrines and markets", items: [{ label: "Fushimi Inari", time: "3 h", detail: "Walk past the first gates." }, { label: "Nishiki Market", time: "2 h", detail: "Lunch from the stalls." }] },
];
const GROWTH: LinePart = { kind: "line", title: "Organizations using AI", unit: "percent of those surveyed", period: "2017 to 2024", x: ["2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024"], series: [{ label: "Organizations", values: [20, 47, 58, 50, 56, 50, 55, 78] }] };
const HISTORY: TimelinePart = {
  kind: "timeline",
  title: "Moments that changed the field",
  events: [{ when: "1956", what: "The field gets its name", detail: "A summer workshop at Dartmouth." }, { when: "1997", what: "Deep Blue beats Kasparov", detail: "" }, { when: "2012", what: "AlexNet wins ImageNet", detail: "Deep learning takes over vision." }, { when: "2022", what: "Chatbots reach the public", detail: "" }],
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
  recipe: [parts.amounts, BAKING],
  flow: [parts.flow, { ...parts.stats, period: "", items: [{ label: "Reused answer", value: "20 ms", detail: "to come back" }, { label: "New answer", value: "2 s", detail: "to come back" }] }],
  loop: [LOOP],
  wide: [WIDE],
  trip: DAYS,
  broad: [GROWTH, HISTORY],
  long: [
    { ...parts.bars, title: long, rows: [{ label: long, low: 1_234_567_890, high: 1_987_654_321 }, { label: "Zero", low: 0, high: 0 }], highlight: long },
    { ...parts.table, columns: ["One", "Two", "Three", "Four", "Five", "Six"], rows: [[long, long, "3", "4", "5", "6"]] },
    { ...parts.stats, items: [{ label: long, value: long, detail: long }] },
    { ...parts.compare, columns: ["Trait", long, long, long], rows: [[long, long, `Yes, ${long}`, "No"]] },
    { ...parts.shares, rows: [{ label: long, share: 99.95 }] },
    { ...parts.amounts, items: [{ label: long, amount: long, detail: long }] },
    { ...parts.steps, items: [{ label: long, time: long, detail: long }] },
    { ...parts.flow, links: [{ from: long, answer: "", to: "Which way?", detail: long }, { from: "Which way?", answer: long, to: `${long}s`, detail: "" }, { from: "Which way?", answer: "Down", to: "End", detail: "" }] },
  ],
  signed: [
    { ...parts.bars, title: "Winter lows", unit: "degrees Celsius", period: "January", rows: [{ label: "Yakutsk", low: -42, high: -38 }, { label: "Oslo", low: -7, high: 2 }, { label: "Cairo", low: 9, high: 9 }], highlight: "Yakutsk" },
    { ...parts.line, title: "Rainfall", unit: "millimetres", period: "this week", x: ["Mon", "Tue"], series: [{ label: "Oslo", values: [0, 0] }] },
  ],
};

const answers: Record<string, Pick<Generated, "text" | "title" | "lead">> = {
  recipe: { text: "how do you make cake", title: "A simple butter cake", lead: "A butter cake takes six ingredients and one bowl, and most of the time is baking and cooling." },
  flow: { text: "how does a semantic cache work", title: "How a semantic cache works", lead: "A semantic cache reuses an old answer when a new question means nearly the same thing." },
  loop: { text: "how does a thermostat work", title: "How a thermostat works", lead: "A thermostat keeps checking the room and switches the heater to match." },
  wide: { text: "how does a refund get approved", title: "How a refund gets approved", lead: "The size of a refund decides who looks at it, and every customer hears back." },
  trip: { text: "plan a 3 day trip to Kyoto", title: "Three days in Kyoto", lead: "Start early at the big sights and keep each day in one part of the city." },
  broad: { text: "create a visualization for ai", title: "The rise of AI", lead: "Most organizations surveyed now use AI, after a few years when adoption stood still." },
};

export function viewFixture(name: string): Generated {
  const base: Generated = { id: "fixture", text: "create a visualization for infectious diseases", title: "Infectious diseases at a glance", lead: LEAD, parts: sets[name] ?? [parts.bars], status: "done", error: null, ...answers[name] };
  if (name === "building" || name === "cut") return { ...base, lead: "", parts: sets.building ?? [], status: name };
  if (name === "headline") return { ...base, lead: LONGEST, parts: sets.building ?? [] };
  if (name === "none") return { ...base, text: "thanks!", title: "", lead: "", parts: [], status: "none" };
  if (name === "unsupported") return { ...base, title: "", lead: "", parts: [], status: "cut", error: "unsupported" };
  return base;
}
