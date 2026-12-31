import { join } from "node:path";
import { drawnSpec, type DesignAnswer } from "@kevinxu-cmd/genui-kit";
import { chromium, webkit, type Browser, type Page } from "@playwright/test";
import { build } from "esbuild";
import { cardProblems } from "../e2e/card-problems";
import type { Tried } from "./drawn-tools";

declare global {
  interface Window {
    show: (card: string) => void;
    refused: string[];
  }
}

export type Made = { one: Tried; answer: DesignAnswer; html: string | null; picture: string };

const WIDTHS = [300, 640];
const root = join(import.meta.dirname, "../..");
const CARD = `
  import { createElement } from "react";
  import { flushSync } from "react-dom";
  import { createRoot } from "react-dom/client";
  import { DrawnCard } from "./src/react/drawn-card";
  import { useDrawnCard } from "./src/react/use-drawn-card";
  function Shown({ tool, values, answer, html }) {
    const transport = { design: async () => answer, ...(html === null ? {} : { draw: async () => ({ html }) }) };
    const card = useDrawnCard(tool, values.fields, { facts: values.facts, transport, onError: (op, error) => { window.refused.push(error.message); } });
    return card.status === "ready" ? createElement(DrawnCard, { card, title: tool.name, onChange: () => undefined }) : null;
  }
  const page = createRoot(document.body.firstElementChild);
  let shown = 0;
  window.show = (card) => { shown += 1; window.refused = []; flushSync(() => page.render(createElement(Shown, { key: shown, ...JSON.parse(card) }))); };
`;
const PAGE = "<!doctype html><html lang=en><title>Card</title><body style='margin:0'><main></main></body></html>";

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

async function openPiece(opened: Page): Promise<void> {
  const tab = await opened.locator(".genui-card").evaluate((card) => card.querySelector("iframe")?.closest("[role=tabpanel]")?.getAttribute("aria-labelledby") ?? card.querySelector("[role=tab]")?.id ?? null);
  if (tab !== null) await opened.locator(`[id="${tab}"]`).click();
}

async function problemsOn(opened: Page, { one: { tool, first, next }, answer, html, picture }: Made): Promise<string[]> {
  const found: string[] = [];
  for (const values of [next, first]) {
    await opened.evaluate((card) => { window.show(card); }, JSON.stringify({ tool, values, answer, html }));
    await opened.waitForFunction((drawn) => document.querySelector(".genui-card") !== null && (!drawn || window.refused.length > 0 || document.querySelector("iframe.genui-piece") !== null), html !== null);
    found.push(...await opened.evaluate(() => window.refused), ...await cardProblems(opened, drawnSpec(tool, values), { ...values.facts, ...values.fields }));
  }
  await openPiece(opened);
  await opened.locator(".genui-card").screenshot({ path: `${picture}-${String(opened.viewportSize()?.width)}.png` });
  return found;
}

export async function cardChecker(): Promise<{ check: (made: Made) => Promise<string[]>; close: () => Promise<void> }> {
  const { outputFiles } = await build({ stdin: { contents: CARD, resolveDir: root, loader: "js" }, bundle: true, format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, write: false });
  const { outputFiles: styles } = await build({ entryPoints: [join(root, "src/react/kit/kit.css")], bundle: true, write: false });
  const browsers = await Promise.all([chromium.launch(), webkit.launch()]);
  const engines = await Promise.all(browsers.map((browser) => pagesIn(browser, outputFiles[0]?.text ?? "", styles[0]?.text ?? "")));
  return {
    async check(made) {
      const found = await Promise.all(engines.flatMap((pages, engine) => pages.map((page) => problemsOn(page, { ...made, picture: `${made.picture}-${engine === 0 ? "chromium" : "webkit"}` }))));
      return [...new Set(found.flat())];
    },
    async close() { await Promise.all(browsers.map((browser) => browser.close())); },
  };
}
