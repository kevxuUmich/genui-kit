import type { Part, PartKind, View } from "../../src/core";

export const samples: { [K in PartKind]: Extract<Part, { kind: K }> } = {
  text: { kind: "text", title: "Reading this", body: "Spread depends on immunity." },
  stats: { kind: "stats", title: "At a glance", period: "2023", items: [{ label: "Measles cases", value: "10.3 million", detail: "people a year" }] },
  bars: {
    kind: "bars",
    title: "How far one case spreads",
    unit: "people infected",
    period: "no immunity",
    rows: [{ label: "Measles", low: 12, high: 18 }, { label: "Flu", low: 1, high: 2 }],
    highlight: "Measles",
  },
  line: { kind: "line", title: "Cases", unit: "millions", period: "2000 to 2020", x: ["2000", "2010", "2020"], series: [{ label: "Measles", values: [36, 14, 7.5] }] },
  shares: { kind: "shares", title: "Electricity by source", unit: "percent of generation", period: "recent year", rows: [{ label: "Fossil fuels", share: 60 }, { label: "Hydropower", share: 14 }] },
  compare: { kind: "compare", title: "Cats and dogs compared", columns: ["Factor", "Cat", "Dog"], rows: [["Typical lifespan", "12 to 18 years", "10 to 13 years"], ["Daily walks needed", "No", "Yes"]] },
  table: { kind: "table", title: "How each spreads", columns: ["Disease", "Route"], rows: [["Measles", "Airborne"], ["Malaria", "Mosquito bites"]] },
  timeline: { kind: "timeline", title: "Milestones", events: [{ when: "1796", what: "Smallpox vaccine", detail: "Edward Jenner" }] },
  steps: { kind: "steps", title: "Outbreak response", items: [{ label: "Find cases", time: "2 days", detail: "Test and trace" }] },
  amounts: { kind: "amounts", title: "Ingredients", items: [{ label: "Flour", amount: "200 g", detail: "sifted" }, { label: "Eggs", amount: "4", detail: "" }] },
  flow: {
    kind: "flow",
    title: "How a cache answers",
    links: [{ from: "Search", answer: "", to: "Close enough?", detail: "Compare the scores" }, { from: "Close enough?", answer: "Yes", to: "Reuse it", detail: "" }, { from: "Close enough?", answer: "No", to: "Ask the model", detail: "" }],
  },
};

export const sampleView: View = { title: "Infectious diseases", lead: "Measles spreads furthest of the diseases shown.", parts: [samples.bars, samples.table] };
