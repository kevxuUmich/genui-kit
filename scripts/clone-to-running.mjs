import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "@playwright/test";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const SUGGESTION = "email dana the q3 deck";
const RUNS = 3;

const pins = [...readFileSync(new URL("../.github/workflows/checks.yml", import.meta.url), "utf8").matchAll(/node-version:\s*(\d+)/gu)].map((match) => match[1]);
const pinned = pins[0];
if (!pinned || pins.some((pin) => pin !== pinned)) throw new Error("The workflow does not pin one Node version.");
if (process.versions.node.split(".")[0] !== pinned) {
  process.stderr.write(`Run this with Node ${pinned}, the version CI pins (this is ${process.version}): nvm use ${pinned}\n`);
  process.exit(1);
}

const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/KEY|TOKEN|SECRET/iu.test(name))),
  PATH: [dirname(process.execPath), process.env.PATH].join(delimiter),
};

const answering = (url) => globalThis.fetch(url).then(() => true, () => false);
const freePort = () => new Promise((resolve, reject) => {
  const probe = createServer().once("error", reject).listen(0, () => {
    const { port } = probe.address();
    probe.close(() => { resolve(port); });
  });
});
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

async function stopped(server) {
  if (server.exitCode !== null || server.signalCode !== null) return;
  process.kill(-server.pid, "SIGTERM");
  await new Promise((resolve) => server.once("exit", resolve));
}

async function serve(cwd, url, port) {
  const server = spawn("npm", ["run", "demo", "--", "--port", String(port)], { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let said = "";
  for (const stream of [server.stdout, server.stderr]) stream.on("data", (chunk) => { said += String(chunk); });
  const until = Date.now() + 120_000;
  while (!(await answering(url))) {
    if (server.exitCode !== null) throw new Error(`npm run demo stopped:\n${said}`);
    if (Date.now() > until) {
      await stopped(server);
      throw new Error(`npm run demo did not answer at ${url} in two minutes:\n${said}`);
    }
    await sleep(100);
  }
  return server;
}

async function firstCard(url) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => { globalThis.sessionStorage.setItem("genui-kit.scenes", "paused"); });
    await page.goto(url);
    const chat = page.getByRole("region", { name: "A chat assistant" });
    await chat.getByRole("button", { name: SUGGESTION, exact: true }).click();
    await chat.getByRole("region", { name: "Send an email" }).waitFor({ timeout: 60_000 });
  } finally {
    await browser.close();
  }
}

async function run() {
  const folder = mkdtempSync(join(tmpdir(), "genui-kit-clone-"));
  const repo = join(folder, "repo");
  const port = await freePort();
  const url = `http://localhost:${String(port)}/`;
  const marks = [performance.now()];
  let server;
  try {
    execFileSync("git", ["clone", "--quiet", "--no-local", REPO, repo], { env, stdio: "inherit" });
    marks.push(performance.now());
    execFileSync("npm", ["ci"], { cwd: repo, env: { ...env, npm_config_cache: join(folder, "npm-cache") }, stdio: "ignore" });
    marks.push(performance.now());
    server = await serve(repo, url, port);
    marks.push(performance.now());
    await firstCard(url);
    marks.push(performance.now());
  } finally {
    if (server) await stopped(server);
    rmSync(folder, { recursive: true, force: true });
  }
  const [start = 0, cloned = 0, installed = 0, served = 0, carded = 0] = marks;
  return { total: carded - start, steps: { clone: cloned - start, install: installed - cloned, server: served - installed, card: carded - served } };
}

const totals = [];
for (let n = 1; n <= RUNS; n++) {
  const { total, steps } = await run();
  totals.push(total);
  process.stdout.write(`run ${String(n)}: ${seconds(total)} to the first card (${Object.entries(steps).map(([step, ms]) => `${step} ${seconds(ms)}`).join(", ")})\n`);
}
process.stdout.write(`median: ${seconds(totals.toSorted((a, b) => a - b)[Math.floor(RUNS / 2)] ?? 0)} from a fresh clone to the first committed card, on Node ${process.version}\n`);
