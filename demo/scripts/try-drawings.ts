import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { drawnSpec, type DrawnSpec, type JsonObject } from "@kevinxu-cmd/genui-kit";
import { claudeDrawer } from "@kevinxu-cmd/genui-kit/server/claude";
import { chromium, webkit } from "@playwright/test";
import { build } from "esbuild";
import { tried, type Tried } from "./drawn-tools";

type Check = (html: string, spec: DrawnSpec, values: JsonObject) => string[];
type Turn = { html: string; problems: string[]; ms: number };
type Result = { app: string; run: number; turns: Turn[]; again: string[]; spec: DrawnSpec; first: JsonObject; next: JsonObject };

const RUNS = 5;
const TRIES = 3;
const ENOUGH = 0.9;
const root = join(import.meta.dirname, "../..");
const ctx = () => ({ request: new Request("https://try.invalid/"), signal: new AbortController().signal, org: "demo", user: "tester", timeZone: "UTC", now: new Date(), key: "", setHeader: () => undefined });
const middle = (list: number[]) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

async function checker(browser: typeof chromium): Promise<{ check: (...args: Parameters<Check>) => Promise<string[]>; close: () => Promise<void> }> {
  const { outputFiles: [file] } = await build({ entryPoints: [join(root, "src/react/drawing/check.ts")], bundle: true, format: "iife", globalName: "kit", write: false });
  if (!file) throw new Error("The check could not be bundled.");
  const opened = await browser.launch();
  const page = await opened.newPage();
  await page.setContent("<!doctype html><body></body>");
  await page.addScriptTag({ content: file.text });
  return {
    check: (...args) => page.evaluate((sent) => (globalThis as unknown as { kit: { drawingProblems: Check } }).kit.drawingProblems(...(JSON.parse(sent) as Parameters<Check>)), JSON.stringify(args)),
    close: () => opened.close(),
  };
}

async function tryOne({ tool, first, next }: Tried, run: number, check: (...args: Parameters<Check>) => Promise<string[]>): Promise<Result> {
  const spec = drawnSpec(tool, first);
  const values = { ...first.facts, ...first.fields };
  const turns: Turn[] = [];
  while (turns.length < TRIES && turns.at(-1)?.problems.length !== 0) {
    const started = performance.now();
    const html = await claudeDrawer()({ tool: spec, previous: turns.at(-1) ?? null }, ctx());
    turns.push({ html, problems: await check(html, spec, values), ms: Math.round(performance.now() - started) });
  }
  const other = { ...next.facts, ...next.fields };
  const same = JSON.stringify(drawnSpec(tool, next)) === JSON.stringify(spec);
  const again = same ? await check(turns.at(-1)?.html ?? "", spec, other) : ["The second request asks for a new drawing."];
  return { app: tool.app ?? tool.name, run, turns, again, spec, first: values, next: other };
}

async function main(): Promise<void> {
  const [chrome, safari] = await Promise.all([checker(chromium), checker(webkit)]);
  const only = process.argv[2];
  const jobs = tried.filter(({ tool }) => only === undefined || tool.app === only).flatMap((one) => Array.from({ length: RUNS }, (_, run) => tryOne(one, run, chrome.check)));
  const results = await Promise.all(jobs);
  let failed = 0;
  for (const { app, run, turns, again, spec, first } of results) {
    const last = turns.at(-1);
    const elsewhere = last?.problems.length === 0 ? await safari.check(last.html, spec, first) : [];
    const passed = last?.problems.length === 0 && elsewhere.length === 0;
    failed += passed ? 0 : 1;
    console.log(`${passed ? "ok  " : "FAIL"} ${app} ${String(run + 1)}`);
    for (const [index, { problems, ms }] of turns.entries()) console.log(`       try ${String(index + 1)}, ${String(ms)} ms: ${problems.join(" ") || "passed"}`);
    const fixed = Object.keys(spec.fields).filter((field) => ["text", "number", "date", "time"].includes(spec.fields[field]?.kind ?? "") && !last?.html.includes(`data-edit="${field}"`));
    if (fixed.length > 0) console.log(`       shown but not editable: ${fixed.join(", ")}`);
    if (again.length > 0) console.log(`       second request: ${again.join(" ")}`);
    if (elsewhere.length > 0) console.log(`       in WebKit: ${elsewhere.join(" ")}`);
  }
  await Promise.all([chrome.close(), safari.close()]);
  mkdirSync(join(root, "coverage"), { recursive: true });
  writeFileSync(join(root, "coverage/drawings.json"), JSON.stringify(results));
  const once = results.filter(({ turns }) => turns.length === 1 && turns[0]?.problems.length === 0).length;
  const times = results.map(({ turns }) => turns.reduce((total, { ms }) => total + ms, 0));
  console.log(`\n${String(results.length)} drawings, ${String(once)} right at once, ${String(failed)} never right. ${String(middle(times))} ms at the median, ${String(Math.max(...times))} ms at worst.`);
  if (failed > results.length * (1 - ENOUGH)) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
