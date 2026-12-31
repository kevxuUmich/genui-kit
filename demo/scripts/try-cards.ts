import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { drawnSpec, type DesignAnswer } from "@kevinxu-cmd/genui-kit";
import { createHandler } from "@kevinxu-cmd/genui-kit/server";
import { claudeStyler } from "@kevinxu-cmd/genui-kit/server/claude";
import { geminiPicker } from "@kevinxu-cmd/genui-kit/server/gemini";
import { chromium, webkit, type Browser, type Page } from "@playwright/test";
import { build } from "esbuild";
import { cardProblems } from "../e2e/card-problems";
import { tried, type Tried } from "./drawn-tools";

declare global {
  interface Window {
    show: (card: string) => void;
  }
}

const RUNS = Number(process.argv[2] ?? 5);
const WIDTHS = [300, 640];
const MOST_MS = 2000;
const root = join(import.meta.dirname, "../..");
const pictures = join(root, "coverage/cards");
const URL = "https://try.invalid/";
const CARD = `
  import { createElement } from "react";
  import { flushSync } from "react-dom";
  import { createRoot } from "react-dom/client";
  import { DrawnCard } from "./src/react/drawn-card";
  import { useDrawnCard } from "./src/react/use-drawn-card";
  function Shown({ tool, values, answer }) {
    const card = useDrawnCard(tool, values.fields, { facts: values.facts });
    return createElement(DrawnCard, { card: { ...card, answer }, title: tool.name, onChange: () => undefined });
  }
  const page = createRoot(document.body.firstElementChild);
  let shown = 0;
  window.show = (card) => { shown += 1; flushSync(() => page.render(createElement(Shown, { key: shown, ...JSON.parse(card) }))); };
`;
const PAGE = "<!doctype html><html lang=en><title>Card</title><body style='margin:0'><main></main></body></html>";

const handler = createHandler({ question: "?", none: "?", actions: {} }, {
  origins: () => true,
  identify: () => ({ org: "try", user: crypto.randomUUID() }),
  run: {},
  pick: geminiPicker(),
  style: claudeStyler(),
});

async function designed({ tool, first }: Tried): Promise<{ answer: DesignAnswer; ms: number }> {
  const started = performance.now();
  const body = JSON.stringify({ op: "design", tool: drawnSpec(tool, first), timeZone: "UTC" });
  const response = await handler(new Request(URL, { method: "POST", headers: { "Content-Type": "application/json", Origin: URL.slice(0, -1) }, body }));
  if (!response.ok) throw new Error(`The design answered ${String(response.status)}.`);
  return { answer: (await response.json()) as DesignAnswer, ms: Math.round(performance.now() - started) };
}

async function pagesIn(browser: Browser, script: string, css: string): Promise<Page[]> {
  return Promise.all(WIDTHS.map(async (width) => {
    const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
    const opened = await context.newPage();
    await opened.setContent(PAGE);
    await opened.addStyleTag({ content: css });
    await opened.addScriptTag({ content: script });
    return opened;
  }));
}

async function problemsOn(opened: Page, { tool, first, next }: Tried, answer: DesignAnswer, picture: string): Promise<string[]> {
  const found: string[] = [];
  for (const values of [next, first]) {
    await opened.evaluate((card) => { window.show(card); }, JSON.stringify({ tool, values, answer }));
    found.push(...await cardProblems(opened, drawnSpec(tool, values), { ...values.facts, ...values.fields }));
  }
  await opened.locator(".genui-card [role=tab]").first().click({ timeout: 50 }).catch(() => undefined);
  await opened.locator(".genui-card").screenshot({ path: `${picture}-${String(opened.viewportSize()?.width)}.png` });
  return found;
}

async function main(): Promise<void> {
  mkdirSync(pictures, { recursive: true });
  const { outputFiles } = await build({ stdin: { contents: CARD, resolveDir: root, loader: "js" }, bundle: true, format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, write: false });
  const { outputFiles: styles } = await build({ entryPoints: [join(root, "src/react/kit/kit.css")], bundle: true, write: false });
  const browsers = await Promise.all([chromium.launch(), webkit.launch()]);
  const opened = await Promise.all(browsers.map((browser) => pagesIn(browser, outputFiles[0]?.text ?? "", styles[0]?.text ?? "")));
  const times: number[] = [];
  let failed = 0;
  let checked = Promise.resolve();
  const kept: object[] = [];
  for (let run = 1; run <= RUNS; run += 1) {
    for (const one of tried) {
      const { answer, ms } = await designed(one);
      times.push(ms);
      const name = one.tool.app ?? one.tool.name;
      kept.push({ name, run, ms, answer });
      checked = checked.then(async () => {
        const found = await Promise.all(opened.flatMap((pages, engine) => pages.map((each) => problemsOn(each, one, answer, join(pictures, `${name}-${String(run)}-${engine === 0 ? "chromium" : "webkit"}`)))));
        const problems = [...new Set([...found.flat(), ...(answer.complete ? [] : ["a model failed."])])];
        failed += problems.length > 0 ? 1 : 0;
        console.log(`${problems.length === 0 ? "ok  " : "FAIL"} ${name} ${String(run)}, ${String(ms)} ms ${problems.join(" ")}`);
      });
    }
  }
  await checked;
  await Promise.all(browsers.map((browser) => browser.close()));
  writeFileSync(join(pictures, "answers.json"), JSON.stringify(kept));
  const median = times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)] ?? 0;
  console.log(`\n${String(times.length)} cards, ${String(failed)} with problems. ${String(median)} ms at the median, ${String(Math.max(...times))} ms at worst.`);
  if (failed > 0 || median > MOST_MS) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
