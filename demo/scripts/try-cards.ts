import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { drawnSpec, kitDesign, type DesignAnswer, type DrawAnswer } from "@kevinxu-cmd/genui-kit";
import { createHandler } from "@kevinxu-cmd/genui-kit/server";
import { claudeDrawer, claudeStyler } from "@kevinxu-cmd/genui-kit/server/claude";
import { geminiPicker } from "@kevinxu-cmd/genui-kit/server/gemini";
import { cardChecker } from "./card-pages";
import { tried, type Tried } from "./drawn-tools";

const RUNS = Number(process.argv[2] ?? 5);
const MODEL = process.argv[3];
const LANES = 4;
const MOST_CARD_MS = 2000;
const MOST_PIECE_MS = 3500;
const ENOUGH = 0.9;
const pictures = join(import.meta.dirname, "../../coverage/cards", MODEL ?? "");
const URL = "https://try.invalid/";
const middle = (list: number[]) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

const handler = createHandler({ question: "?", none: "?", actions: {} }, {
  origins: () => true,
  identify: () => ({ org: "try", user: crypto.randomUUID() }),
  run: {},
  resolveTool: (name) => {
    const found = tried.find(({ tool }) => tool.name === name);
    return found ? drawnSpec(found.tool) : null;
  },
  pick: geminiPicker(),
  style: claudeStyler(),
  draw: claudeDrawer(MODEL === undefined ? {} : { model: MODEL }),
});

async function asked(request: object): Promise<{ answer: unknown; ms: number }> {
  const started = performance.now();
  const response = await handler(new Request(URL, { method: "POST", headers: { "Content-Type": "application/json", Origin: URL.slice(0, -1) }, body: JSON.stringify({ ...request, timeZone: "UTC" }) }));
  if (!response.ok) throw new Error(`The route answered ${String(response.status)}.`);
  return { answer: await response.json(), ms: Math.round(performance.now() - started) };
}

async function made(one: Tried, run: number) {
  const spec = drawnSpec(one.tool);
  const { answer: designed, ms } = await asked({ op: "design", tool: spec });
  const answer = designed as DesignAnswer;
  const chosen = Object.keys(spec.fields).filter((name) => answer.parts[name] === "drawn");
  const picked = chosen.join() === (one.piece ?? "");
  const parts = Object.fromEntries(Object.entries(answer.parts).map(([name, part]) => [name, name === one.piece ? "drawn" : part === "drawn" ? "rows" : part]));
  const design = { ...answer, parts };
  const { dark, ground, text, quiet, line, accent } = kitDesign(spec, design).colors;
  const field = spec.fields[one.piece ?? ""];
  const piece = field ? await asked({ op: "draw", tool: { name: spec.name, app: spec.app }, piece: { name: one.piece, label: field.label, items: field.items }, look: { dark, ground, text, quiet, line, accent } }) : null;
  return { one, run, name: one.tool.app ?? one.tool.name, answer: design, ms, picked, chosen, html: (piece?.answer as DrawAnswer | undefined)?.html ?? null, pieceMs: piece?.ms ?? null };
}

async function main(): Promise<void> {
  mkdirSync(pictures, { recursive: true });
  const { check, close } = await cardChecker();
  const jobs = Array.from({ length: RUNS }, (_, run) => tried.filter(({ piece }) => MODEL === undefined || piece !== undefined).map((one) => ({ one, run: run + 1 }))).flat();
  const cards: Awaited<ReturnType<typeof made>>[] = [];
  const failed = { cards: 0, pieces: 0 };
  let checked = Promise.resolve();
  await Promise.all(Array.from({ length: LANES }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const card = await made(job.one, job.run);
      cards.push(card);
      checked = checked.then(async () => {
        const problems = [...await check({ ...card, picture: join(pictures, `${card.name}-${String(card.run)}`) }), ...(card.answer.complete ? [] : ["a model failed."])];
        if (problems.length > 0) failed[card.html === null ? "cards" : "pieces"] += 1;
        console.log(`${problems.length === 0 ? "ok  " : "FAIL"} ${card.name} ${String(card.run)}, ${String(card.ms)} ms${card.pieceMs === null ? "" : `, piece ${String(card.pieceMs)} ms`}${card.picked ? "" : `, asked to draw: ${card.chosen.join(", ") || "nothing"}`} ${problems.join(" ")}`);
      });
    }
  }));
  await checked;
  await close();
  writeFileSync(join(pictures, "answers.json"), JSON.stringify(cards));
  const [times, pieceTimes] = [cards.map(({ ms }) => ms), cards.flatMap(({ pieceMs }) => pieceMs ?? [])];
  const wrong = cards.filter(({ picked }) => !picked).length;
  console.log(`\n${String(times.length)} cards, ${String(failed.cards)} with problems and ${String(wrong)} with the wrong piece picked. ${String(middle(times))} ms at the median, ${String(Math.max(...times))} ms at worst.`);
  console.log(`${String(pieceTimes.length)} pieces, ${String(failed.pieces)} with problems. ${String(middle(pieceTimes))} ms at the median, ${String(Math.max(...pieceTimes))} ms at worst.`);
  if (failed.cards > 0 || wrong > 0 || failed.pieces > pieceTimes.length * (1 - ENOUGH) || middle(times) > MOST_CARD_MS || (MODEL === undefined && middle(pieceTimes) > MOST_PIECE_MS)) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
