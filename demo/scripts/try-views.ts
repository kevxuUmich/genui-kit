import { arrange, checkLead, checkPart, type BarsPart, type Part, type StatsPart, type View } from "@kevinxu-cmd/genui-kit";
import { claudeGenerator } from "@kevinxu-cmd/genui-kit/server/claude";
import { recordedViews } from "../src/recordings/views";

type Ask = { ask: string; wanted: boolean; previous?: View };
type Tried = Ask & { title: string; lead: string; parts: Part[]; lost: string[]; firstMs: number | null; ms: number };

const AT_ONCE = 6;
const FIRST_LINE_MS = 3000;
const AMOUNT = /million|billion|percent|%/iu;
const DISEASES = Array.from({ length: 20 }, () => "create an visualization for infectious diseases");
const VARIED = [
  "compare the planets by size", "how is the world's electricity generated", "compare electric cars and hybrids", "cats vs dogs as pets",
  "explain how vaccines work", "visualize world population since 1950", "timeline of the space race", "compare postgres, mysql and sqlite",
  "what is a household budget usually spent on", "plan a 3 day trip to Kyoto", "chart the tallest mountains", "how do I start a vegetable garden",
  "iphone vs android", "show me the water cycle", "compare coffee, tea and energy drinks", "break down the composition of air",
  "history of the internet", "visualize how sleep changes with age", "renting vs buying a home", "explica las estaciones del año",
];
const FOLLOW_UPS = ["make it a timeline", "make it a timeline", "make it a pie chart", "just show malaria and tuberculosis"];
const NO_VIEW = [
  "thanks", "ok", "that was great, thank you", "don't buy the socks", "how does this app work?", "did you send it?",
  "send sam the report", "book a table for two", "hello there", "translate good morning to French", "never mind", "asdf",
];

const ctx = () => ({ request: new Request("https://try.invalid/"), signal: new AbortController().signal, org: "demo", user: "tester", timeZone: "UTC", now: new Date(), key: "", setHeader: () => undefined });

async function tryOne({ ask, wanted, previous }: Ask): Promise<Tried> {
  const start = performance.now();
  const tried: Tried = { ask, wanted, title: "", lead: "", parts: [], lost: [], firstMs: null, ms: 0 };
  for await (const chunk of claudeGenerator()({ text: ask, previous: previous ?? null }, ctx())) {
    if ("title" in chunk) tried.title = chunk.title;
    else if ("lead" in chunk) tried.lead = checkLead(chunk.lead) ?? "";
    else {
      const part = checkPart(chunk.part);
      if (part) tried.parts.push(part);
      else tried.lost.push(JSON.stringify(chunk.part));
    }
    if (arrange(tried, true).length > 0) tried.firstMs ??= performance.now() - start;
  }
  return { ...tried, ms: performance.now() - start };
}

function problems({ wanted, lead, parts, lost }: Tried): string[] {
  if (!wanted) return parts.length > 0 ? ["built a view nobody asked for"] : [];
  const undated = parts.some((part) => part.kind === "timeline" && part.events.some(({ when }) => AMOUNT.test(when)));
  return [...(undated ? ["dates an event with an amount"] : []), ...(parts.length === 0 ? ["built nothing"] : []), ...(lead === "" ? ["has no headline"] : []), ...lost.map((part) => `lost to the check: ${part}`)];
}

const sayStats = ({ items }: StatsPart) => `stats ${items.map(({ label, value }) => `${label}: ${value}`).join(", ")}`;
const sayBars = ({ highlight }: BarsPart) => `bars, ${highlight || "none"} lit`;

function shapeOf(view: Tried): string {
  const say = (part: Part) => (part.kind === "stats" ? sayStats(part) : part.kind === "bars" ? sayBars(part) : part.kind);
  return arrange(view).map((line) => `[${line.map(say).join(" | ")}]`).join(" ");
}

async function main(): Promise<void> {
  const previous = recordedViews[0]?.view;
  if (!previous) throw new Error("There is no recorded view to follow up on.");
  const queue: Ask[] = [...[...DISEASES, ...VARIED].map((ask) => ({ ask, wanted: true })), ...FOLLOW_UPS.map((ask) => ({ ask, wanted: true, previous })), ...NO_VIEW.map((ask) => ({ ask, wanted: false }))];
  const tried: Tried[] = [];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) tried.push(await tryOne(next));
  }));
  let failed = 0;
  for (const one of tried) {
    const found = problems(one);
    failed += found.length;
    console.log(`${found.length > 0 ? "FAIL" : "ok  "} ${one.ask}\n       ${one.lead}\n       ${shapeOf(one)}${found.map((problem) => `\n       ${problem}`).join("")}`);
  }
  const first = tried.flatMap(({ firstMs }) => firstMs ?? []).toSorted((a, b) => a - b);
  const median = first[Math.floor(first.length / 2)] ?? Infinity;
  console.log(`\n${String(tried.length)} requests, ${String(failed)} problems. First line on screen: ${String(Math.round(median))} ms at the median, ${String(Math.round(first.at(-1) ?? 0))} ms at worst.`);
  if (failed > 0 || median > FIRST_LINE_MS) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
