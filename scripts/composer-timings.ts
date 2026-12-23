import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "@playwright/test";
import evalCases from "../demo/genui.eval.json" with { type: "json" };
import fillCases from "../demo/genui.fill.json" with { type: "json" };
import pace from "../demo/src/scenes/pace.json" with { type: "json" };

type Step = { step: string; ms: number };
type Fill = { text: string; end: number | null; steps: Step[] };
type Log = { enter: number | null; card: boolean; confirm: number | null; fills: Fill[]; refused: string[] };
export type Typed = { text: string; card: boolean; enterToConfirm: number | null; completeAtEnter: boolean; steps: Step[] };

declare global {
  interface Window {
    genuiTimings: Log;
  }
}

const REPO = fileURLToPath(new URL("..", import.meta.url));
const RUNS = 3;
const LEAST = 50;
const WAIT_MS = 15_000;
const MINUTE_MS = 60_000;
const TRIES = 3;
const STEPS = ["parse", "entities", "lookup", "texts"];

function instrument(): void {
  if (location.protocol === "about:") return;
  sessionStorage.setItem("genui-kit.scenes", "paused");
  const log: Log = { enter: null, card: false, confirm: null, fills: [], refused: [] };
  window.genuiTimings = log;
  const send = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await send(input, init);
    const url = input instanceof Request ? input.url : String(input);
    if (!url.endsWith("/api/genui")) return response;
    if (response.status === 429) {
      void response.clone().json().then((body: { error?: string }) => { log.refused.push(body.error ?? "unknown"); }, () => { log.refused.push("unknown"); });
    }
    const request = typeof init?.body === "string" ? (JSON.parse(init.body) as { op?: string; text?: string }) : {};
    if (request.op === "fill" && response.ok) {
      const fill: Fill = { text: request.text ?? "", end: null, steps: [] };
      log.fills.push(fill);
      void response.clone().text().then((raw) => {
        fill.end = performance.now();
        fill.steps = raw.trim().split("\n").flatMap((line) => {
          const { step, ms } = JSON.parse(line) as { step: string; ms?: number };
          return typeof ms === "number" ? [{ step, ms }] : [];
        });
      }, () => undefined);
    }
    return response;
  };
  const chat = () => document.querySelector('section[aria-labelledby="chat-h"]');
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || log.enter !== null) return;
    log.enter = performance.now();
    log.card = Boolean(chat()?.querySelector(".frame"));
  }, true);
  new MutationObserver(() => {
    if (log.enter === null || log.confirm !== null) return;
    const buttons = [...(chat()?.querySelectorAll<HTMLButtonElement>(".frame .frame-btn[data-kind=primary]") ?? [])];
    if (buttons.some((button) => !button.disabled && button.textContent.startsWith(button.closest(".frame")?.getAttribute("aria-label") ?? "\u0000"))) log.confirm = performance.now();
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["disabled"] });
}

const freePort = () => new Promise<number>((resolve, reject) => {
  const probe = createServer().once("error", reject).listen(0, () => {
    const { port } = probe.address() as AddressInfo;
    probe.close(() => { resolve(port); });
  });
});

const answering = (url: string) => fetch(url).then(() => true, () => false);

async function stopped(server: ChildProcess): Promise<void> {
  if (server.exitCode !== null || server.signalCode !== null || server.pid === undefined) return;
  const exited = new Promise((resolve) => server.once("exit", resolve));
  process.kill(-server.pid, "SIGTERM");
  await exited;
}

async function serve(port: number, url: string): Promise<ChildProcess> {
  const server = spawn("npm", ["run", "demo", "--", "--port", String(port)], { cwd: REPO, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let said = "";
  for (const stream of [server.stdout, server.stderr]) stream.on("data", (chunk: Buffer) => { said += String(chunk); });
  const until = Date.now() + 120_000;
  while (!(await answering(url))) {
    if (server.exitCode !== null || Date.now() > until) {
      await stopped(server);
      throw new Error(`npm run demo did not answer at ${url}:\n${said}`);
    }
    await sleep(100);
  }
  return server;
}

export async function typeOne(browser: Browser, url: string, text: string, gap: () => number): Promise<Log> {
  const context = await browser.newContext();
  try {
    await context.addInitScript(instrument);
    const page = await context.newPage();
    await page.goto(url);
    await page.getByRole("region", { name: "A chat assistant" }).getByRole("textbox", { name: "Message the assistant" }).click();
    let due = performance.now();
    for (const [index, { segment }] of [...new Intl.Segmenter().segment(text)].entries()) {
      if (index > 0) due += gap();
      await sleep(Math.max(0, due - performance.now()));
      await page.keyboard.type(segment);
    }
    await sleep(gap());
    await page.keyboard.press("Enter");
    const settled = (typed: string) => {
      const log = window.genuiTimings;
      return !log.card || (log.confirm !== null && log.fills.some((fill) => fill.text === typed && fill.end !== null));
    };
    await page.waitForFunction(settled, text, { timeout: WAIT_MS }).catch(() => undefined);
    return await page.evaluate(() => window.genuiTimings);
  } finally {
    await context.close();
  }
}

export function summary(text: string, log: Log): Typed {
  const final = log.fills.findLast((fill) => fill.text === text && fill.end !== null);
  return {
    text,
    card: log.card,
    enterToConfirm: log.enter !== null && log.confirm !== null ? log.confirm - log.enter : null,
    completeAtEnter: final?.end != null && log.enter !== null && final.end <= log.enter,
    steps: final?.steps ?? [],
  };
}

async function measured(browser: Browser, url: string, text: string, gap: () => number): Promise<Typed> {
  for (let tries = 1; ; tries++) {
    const log = await typeOne(browser, url, text, gap);
    if (log.refused.includes("cap")) throw new Error("The route answered with its cap, so what followed would be offline answers: give it GEMINI_API_KEY or TYPESAFE_API_KEY, and ANTHROPIC_API_KEY, in demo/.dev.vars, raise CAP_DECIDE and CAP_FILL there for the run, and start it again.");
    if (log.refused.length === 0) return summary(text, log);
    if (tries === TRIES) throw new Error(`The route kept refusing ${JSON.stringify(text)}: ${log.refused.join(", ")}.`);
    await sleep(MINUTE_MS);
  }
}

export async function timings(messages: string[], runs: number, gaps: number[]): Promise<Typed[]> {
  let at = 0;
  const gap = () => gaps[at++ % gaps.length] ?? 0;
  const typed: Typed[] = [];
  for (let run = 1; run <= runs; run++) {
    const port = await freePort();
    const url = `http://localhost:${String(port)}/`;
    const server = await serve(port, url);
    const browser = await chromium.launch();
    try {
      for (const text of messages) typed.push(await measured(browser, url, text, gap));
    } finally {
      await browser.close();
      await stopped(server);
    }
  }
  return typed;
}

const rank = (values: number[], share: number) => values.toSorted((a, b) => a - b)[Math.max(0, Math.ceil(share * values.length) - 1)];
const ms = (value: number | undefined) => (value === undefined ? "-" : `${String(Math.round(value))} ms`);

export function report(typed: Typed[], runs: number): string {
  const carded = typed.filter((one) => one.card);
  const byStep = new Map<string, number[]>(STEPS.map((step) => [step, []]));
  for (const one of carded) {
    const longest = new Map<string, number>();
    for (const { step, ms: took } of one.steps) longest.set(step, Math.max(longest.get(step) ?? 0, took));
    for (const [step, took] of longest) byStep.get(step)?.push(took);
  }
  const waits = carded.flatMap((one) => (one.enterToConfirm === null ? [] : [one.enterToConfirm]));
  const complete = carded.filter((one) => one.completeAtEnter).length;
  const row = (name: string, values: number[]) => `${name.padEnd(26)}${ms(rank(values, 0.5)).padStart(9)}${ms(rank(values, 0.9)).padStart(9)}${String(values.length).padStart(6)}`;
  return [
    `${String(typed.length / runs)} messages typed ${String(runs)} times each; ${String(carded.length)} of ${String(typed.length)} showed a card at Enter`,
    `${"".padEnd(26)}${"median".padStart(9)}${"p90".padStart(9)}${"n".padStart(6)}`,
    ...[...byStep].map(([step, values]) => row(`fill, ${step}`, values)),
    row("Enter to Confirm enabled", waits),
    `Confirm not enabled within ${String(WAIT_MS / 1000)} s of Enter: ${String(carded.length - waits.length)}`,
    `fills complete at Enter: ${String(Math.round((100 * complete) / Math.max(1, carded.length)))}% (${String(complete)} of ${String(carded.length)})`,
  ].join("\n");
}

async function main(): Promise<void> {
  if (pace.source !== "recorded") throw new Error("demo/src/scenes/pace.json is seeded: type the scenes' messages once at /pace.html under `npm run demo`, so the gaps are a person's.");
  const cases: { text: string; expect?: unknown; action?: string }[] = [...evalCases, ...fillCases];
  const messages = [...new Set(cases.filter((one) => (typeof one.expect === "string" ? one.expect : one.action) !== "none").map((one) => one.text))];
  if (messages.length < LEAST) throw new Error(`The eval and fill cases hold ${String(messages.length)} messages with an action, and the measurement types at least ${String(LEAST)}.`);
  const gaps = Object.values(pace.texts).flatMap((each) => each.slice(1));
  process.stdout.write(`${report(await timings(messages, RUNS, gaps), RUNS)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
