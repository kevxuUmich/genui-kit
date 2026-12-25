import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readArgs } from "../../src/cli/args";
import { runEval } from "../../src/cli/eval";
import { latencyLine } from "../../src/cli/metrics";
import { createOfflineMatcher } from "../../src/core";
import { classifyInput, WriterAuthError, type ClassifyAnswer, type ClassifyInput, type Writer } from "../../src/server";
import { config } from "../fixtures/config";

const CONFIG = fileURLToPath(new URL("../fixtures/config.ts", import.meta.url));
const FILL = fileURLToPath(new URL("../fixtures/genui.fill.json", import.meta.url));
const MIN = 0.15;
const NAMES = ["none", ...Object.keys(config.actions)];

let dir = "";
let lines: string[] = [];
const out = (line: string) => {
  lines.push(line);
};
const printed = () => lines.join("\n");

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "genui-eval-"));
  lines = [];
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function file(name: string, body: unknown): string {
  const path = join(dir, name);
  writeFileSync(path, typeof body === "string" ? body : JSON.stringify(body));
  return path;
}

const offline = createOfflineMatcher(config);
const right = (text: string) => offline(text).action;
const runnerUp = (action: string) => (action === "none" ? "send_email" : "none");
const spread = (top: string, p: number, second: string, q: number) =>
  Object.fromEntries(NAMES.map((name) => [name, name === top ? p : name === second ? q : (1 - p - q) / 2]));
const sure = (text: string) => spread(right(text), 0.88, runnerUp(right(text)), 0.06);

function model(id: string, answer: (text: string) => Record<string, number>) {
  const classify = vi.fn((input: ClassifyInput) => Promise.resolve<ClassifyAnswer>({ probabilities: answer(input.text), model: id }));
  return { maxOptions: 255, classify };
}

test("offline prints each case's answer, probability, margin and model, and a wrong answer fails", async () => {
  const wrong = file("cases.json", [
    { text: "email the deck to dana", expect: "send_email" },
    { text: "coffee with sam friday at noon", expect: "send_email" },
  ]);
  expect(await runEval({ config: CONFIG, cases: wrong, online: false, minMargin: MIN }, { out })).toBe(1);
  expect(printed()).toMatch(/email the deck to dana\s+send_email\s+0\.\d\d\s+0\.\d\d\s+offline\n/);
  expect(printed()).toMatch(/coffee with sam friday at noon\s+create_event\s+0\.\d\d\s+0\.\d\d\s+offline\s+expected send_email/);
  lines = [];
  expect(await runEval({ config: CONFIG, online: false, minMargin: MIN }, { out })).toBe(0);
  expect(printed()).toMatch(/what time is it\s+none\s+0\.\d\d\s+0\.\d\d\s+offline/);
  expect(printed()).not.toMatch(/expected|margin under|latency/);
});

test("each pin is a case alone and followed by example words, and examples are reported apart", async () => {
  const wrongExample = model("jev-1", (text) => (text === "email sam the notes from friday" ? spread("post_message", 0.9, "send_email", 0.05) : sure(text)));
  expect(await runEval({ config: CONFIG, online: true, minMargin: MIN }, { classify: wrongExample, out })).toBe(0);
  const asked = wrongExample.classify.mock.calls.map(([input]) => input.text);
  expect(asked).toEqual(expect.arrayContaining(["send an email", "send an email dana the q3 deck", "send an email sam the notes from friday"]));
  expect(wrongExample.classify).toHaveBeenCalledWith(classifyInput(config, "email the deck to dana"), expect.anything());
  expect(printed()).toMatch(/pins\n[\s\S]*send an email dana the q3 deck\s+send_email\s+0\.88\s+0\.82\s+jev-1/);
  expect(printed()).toMatch(/examples[^\n]*\n[\s\S]*email sam the notes from friday\s+post_message\s+0\.90\s+0\.85\s+jev-1\s+expected send_email/);
});

test("online fails a margin under --min-margin and prints the floor", async () => {
  const thin = model("jev-1", (text) => {
    if (text === "lunch with maya friday at noon") return spread("send_email", 0.705, "create_event", 0.2);
    if (text === "tell the team the deploy is green") return spread("none", 0.9, "post_message", 0.05);
    return spread(right(text), 0.5, runnerUp(right(text)), 0.45);
  });
  expect(await runEval({ config: CONFIG, online: true, minMargin: MIN }, { classify: thin, out })).toBe(1);
  expect(printed()).toMatch(/email the deck to dana\s+send_email\s+0\.50\s+0\.05\s+jev-1\s+margin under 0\.15/);
  expect(printed()).toContain("floor 0.71");
  expect(printed()).toMatch(/latency p50 \d+ ms, p90 \d+ ms, max \d+ ms over \d+ decisions asked one at a time/);
});

test("latency is read at the nearest rank of every decision's time", () => {
  expect(latencyLine([130.4, 100, 499.6, 120])).toBe("latency p50 120 ms, p90 500 ms, max 500 ms over 4 decisions asked one at a time");
  expect(latencyLine([180])).toBe("latency p50 180 ms, p90 180 ms, max 180 ms over 1 decision asked one at a time");
});

test("--provider gemini asks Gemini Decisions for every case and names its model", async () => {
  vi.stubEnv("GEMINI_API_KEY", "g-test");
  const fetch = vi.fn((_: string, init: RequestInit) => {
    const { input } = JSON.parse(init.body as string) as { input: string };
    return Promise.resolve(Response.json({ answers: { action: { type: "choice", probabilities: sure(input) } } }));
  });
  vi.stubGlobal("fetch", fetch);
  expect(await runEval({ config: CONFIG, online: true, provider: "gemini", minMargin: MIN }, { out })).toBe(0);
  expect(fetch).toHaveBeenCalledWith("https://generativelanguage.googleapis.com/v1beta/decisions", expect.anything());
  expect(printed()).toMatch(/email the deck to dana\s+send_email\s+0\.88\s+0\.82\s+gemini-decision-2/);
  expect(printed()).toContain("gemini-decision-2 is uncalibrated");
});

test("an answer from a model with no thresholds of its own is called uncalibrated", async () => {
  expect(await runEval({ config: CONFIG, online: true, minMargin: MIN }, { classify: model("jev-2", sure), out })).toBe(0);
  expect(printed()).toMatch(/jev-2 is uncalibrated/);
  lines = [];
  const calibrated = file("genui.config.ts", `export default ${JSON.stringify({ ...config, thresholds: { models: { "jev-1": { commitAt: 0.74 } } } })};`);
  file("genui.eval.json", [{ text: "email the deck to dana", expect: "send_email" }]);
  expect(await runEval({ config: calibrated, online: true, minMargin: MIN }, { classify: model("jev-1", sure), out })).toBe(0);
  expect(printed()).not.toContain("uncalibrated");
});

test("--fill fails on any field mismatch and reports the pass rate", async () => {
  const writer: Writer = {
    entities: () => Promise.resolve({ to: ["dana"], attachment: ["the q3 deck"] }),
    texts: () => Promise.resolve({ subject: "Q3 deck", body: "Here it is." }),
  };
  expect(await runEval({ config: CONFIG, online: false, minMargin: MIN, fill: FILL }, { write: writer, out })).toBe(1);
  expect(printed()).toMatch(/to\s+match\s+\["c-dana"\]/);
  expect(printed()).toMatch(/attachment\s+match\s+"f-q3"/);
  expect(printed()).toMatch(/subject\s+match\s+"Q3 deck"/);
  expect(printed()).toMatch(/body\s+miss\s+"Here it is\."\s+expected "Here is the Q3 deck\."/);
  expect(printed()).toContain("3 of 4 fields match (75%)");
  lines = [];
  const refused: Writer = { entities: () => Promise.reject(new WriterAuthError()), texts: () => Promise.reject(new WriterAuthError()) };
  expect(await runEval({ config: CONFIG, online: false, minMargin: MIN, fill: FILL }, { write: refused, out })).toBe(2);
  expect(printed()).toContain("ANTHROPIC_API_KEY");
});

test("--online without a key exits 2 and names the variable to set", async () => {
  vi.stubEnv("TYPESAFE_API_KEY", "");
  expect(await runEval({ config: CONFIG, online: true, minMargin: MIN }, { out })).toBe(2);
  expect(printed()).toContain("TYPESAFE_API_KEY");
  vi.stubEnv("GEMINI_API_KEY", "");
  expect(await runEval({ config: CONFIG, online: true, provider: "gemini", minMargin: MIN }, { out })).toBe(2);
  expect(printed()).toContain("GEMINI_API_KEY");
});

test("a config or cases the eval cannot trust exit 2 and say why", async () => {
  const refused = file("genui.config.ts", `export default ${JSON.stringify({ ...config, actions: { ...config.actions, none: config.actions.post_message } })};`);
  expect(await runEval({ config: refused, online: false, minMargin: MIN }, { out })).toBe(2);
  expect(printed()).toMatch(/refused[\s\S]*none/);
  for (const [cases, why] of [
    [[{ text: "email dana the q3 deck", expect: "send_email" }], /one of send_email's examples/],
    [[{ text: "file a bug", expect: "create_issue" }], /neither an action in the config nor "none"/],
    [[{ words: "email dana" }], /not in the expected shape/],
  ] as const) {
    lines = [];
    expect(await runEval({ config: CONFIG, cases: file("cases.json", cases), online: false, minMargin: MIN }, { out })).toBe(2);
    expect(printed()).toMatch(why);
  }
  lines = [];
  expect(await runEval({ config: CONFIG, cases: join(dir, "missing.json"), online: false, minMargin: MIN }, { out })).toBe(2);
  expect(printed()).toContain("missing.json");
});

test("the command line reads into options, and a mistake prints the usage", () => {
  expect(readArgs(["eval"])).toEqual({ run: { config: "genui.config.ts", online: false, minMargin: 0.15 } });
  const all = ["eval", "--config", "app/genui.config.ts", "--cases", "c.json", "--online", "--min-margin", "0.2", "--fill", "f.json"];
  expect(readArgs(all)).toEqual({ run: { config: "app/genui.config.ts", cases: "c.json", online: true, minMargin: 0.2, fill: "f.json" } });
  expect(readArgs(["eval", "--online", "--provider", "gemini"])).toEqual({ run: { config: "genui.config.ts", online: true, provider: "gemini", minMargin: 0.15 } });
  const wrongProvider = [["eval", "--provider", "gemini"], ["eval", "--online", "--provider", "openai"]];
  for (const argv of [[], ["run"], ["eval", "extra"], ["eval", "--min-margin", "x"], ["eval", "--min-margin", "1.5"], ["eval", "--nope"], ...wrongProvider]) {
    expect(readArgs(argv)).toMatchObject({ code: 2, print: expect.stringContaining("Usage: genui eval") as unknown });
  }
  expect(readArgs(["--help"])).toMatchObject({ code: 0, print: expect.stringContaining("Usage: genui eval") as unknown });
});

test("only held-out cases contribute to per-action scores and the UI error counts", async () => {
  const mixed = model("test", (text) => {
    if (text === "email the deck to dana") return spread("send_email", 0.53, "create_event", 0.43);
    if (text === "lunch with maya friday at noon") return spread("create_event", 0.55, "none", 0.2);
    if (text === "tell the team the deploy is green") return spread("none", 0.9, "post_message", 0.08);
    if (text === "what time is it") return spread("send_email", 0.96, "none", 0.04);
    return sure(text);
  });
  expect(await runEval({ config: CONFIG, online: true, minMargin: MIN }, { classify: mixed, out })).toBe(1);
  expect(printed()).toContain("held-out answers 2/4 correct");
  expect(printed()).toContain("send_email 1/1");
  expect(printed()).toContain("post_message 0/1");
  expect(printed()).toContain("none 0/1");
  expect(printed()).toContain("1 committed (1 wrong), 1 ghost, 1 choose, 1 input");
  expect(printed()).toContain("1/1 unwanted suggestions, 1/3 missed actions");
});

test("an empty or repeated held-out set and a pin counted twice cannot inflate the score", async () => {
  const probe = { text: "email sam tomorrow", expect: "send_email" };
  for (const cases of [[], [probe, { ...probe, text: " EMAIL SAM tomorrow!" }], [{ ...probe, text: "send an email" }]]) {
    expect(await runEval({ config: CONFIG, online: false, minMargin: MIN, cases: file("bad.json", cases) }, { out })).toBe(2);
  }
});

test("malformed probability maps are never scored as correct abstentions", async () => {
  const cases = file("none.json", [{ text: "unrelated", expect: "none" }]);
  for (const probabilities of [{}, { none: 1.1 }, { none: Number.NaN }, { invented: 0.7, none: 0.3 }, { none: 0 }]) {
    const classify = model("test", () => probabilities);
    expect(await runEval({ config: CONFIG, cases, online: true, minMargin: MIN }, { classify, out })).toBe(2);
  }
});

test("no threshold can prevent a wrong commit at probability one", async () => {
  const classify = model("test", () => ({ send_email: 1, none: 0 }));
  expect(await runEval({ config: CONFIG, online: true, minMargin: MIN }, { classify, out })).toBe(1);
  expect(printed()).toContain("no safe floor");
  expect(printed()).not.toContain("floor 1.01");
});

test("a field can require a specific set of unresolved candidates", async () => {
  const candidates = ["d1", "d2"].map((id) => ({ id, label: "Dana", detail: id, value: id }));
  const item = { text: "email Dana", action: "send_email", expect: { to: [] }, candidates: { contact: candidates } };
  const write: Writer = { entities: async () => ({ to: ["Dana"] }), texts: async () => ({}) };
  const run = (picks: string[]) => runEval({ config: CONFIG, online: false, minMargin: MIN, fill: file("fill.json", [{ ...item, picks: { to: picks } }]) }, { write, out });
  expect(await run(["d2", "d1"])).toBe(0);
  expect(printed()).toContain("left to pick from d1, d2");
  expect(await run(["d1", "d3"])).toBe(1);
  expect(printed()).toContain("expected picks d1, d3");
  const noPicks = { ...item, expect: { to: null }, picks: { to: ["d1", "d2"] } };
  const missing: Writer = { entities: async () => ({}), texts: async () => ({}) };
  expect(await runEval({ config: CONFIG, online: false, minMargin: MIN, fill: file("fill.json", [noPicks]) }, { write: missing, out })).toBe(1);
});

test("an empty fill file, an empty expectation, or picks for a non-entity fail before using the writer", async () => {
  const item = { text: "email Dana", action: "send_email", expect: {} };
  const entities = vi.fn(async () => ({}));
  const write = { entities, texts: async () => ({}) };
  for (const cases of [[], [item], [{ ...item, expect: { body: null }, picks: { body: ["one", "two"] } }]]) {
    expect(await runEval({ config: CONFIG, online: false, minMargin: MIN, fill: file("fill.json", cases) }, { write, out })).toBe(2);
  }
  expect(entities).not.toHaveBeenCalled();
});

test("a writer that returns no answer cannot pass a null field check", async () => {
  const fill = file("fill.json", [{ text: "email Dana", action: "send_email", expect: { to: null } }]);
  const write: Writer = { entities: async () => null, texts: async () => ({}) };
  expect(await runEval({ config: CONFIG, online: false, minMargin: MIN, fill }, { write, out })).toBe(2);
  expect(printed()).toContain("no answer");
});

test("a lookup with only filler words cannot select the only contact", async () => {
  const item = {
    text: "email the", action: "send_email", expect: { to: null },
    candidates: { contact: [{ id: "d1", label: "Dana", detail: "Sales", value: "d1" }] },
  };
  const write: Writer = { entities: async () => ({ to: ["the"] }), texts: async () => ({}) };
  expect(await runEval({ config: CONFIG, online: false, minMargin: MIN, fill: file("fill.json", [item]) }, { write, out })).toBe(0);
});

test("a config whose action can be undone runs its fill cases without an app's undo binding", async () => {
  const undoable = file("undoable.ts", `
    import { config } from ${JSON.stringify(CONFIG)};
    const effects = () => ({});
    export default { ...config, actions: { ...config.actions, send_email: { ...config.actions.send_email, effects, undo: "binding" } } };
  `);
  const fill = file("fill.json", [{ text: "email the", action: "send_email", expect: { to: null } }]);
  const write: Writer = { entities: async () => ({}), texts: async () => ({}) };
  const cases = join(dirname(CONFIG), "genui.eval.json");
  expect(await runEval({ config: undoable, cases, online: false, minMargin: MIN, fill }, { write, out })).toBe(0);
});

test("an invalid fill suite is rejected before any online decision calls", async () => {
  const classify = model("test", sure);
  const fill = file("broken.json", [{ action: "send_email", text: "email Dana", expect: { unknown: "Dana" } }]);
  expect(await runEval({ config: CONFIG, online: true, minMargin: MIN, fill }, { classify, out })).toBe(2);
  expect(classify.classify).not.toHaveBeenCalled();
});

test("the summary distinguishes an untested category from a zero error rate", async () => {
  const cases = file("one.json", [{ text: "email Dana the deck", expect: "send_email" }]);
  expect(await runEval({ config: CONFIG, online: false, minMargin: MIN, cases }, { out })).toBe(0);
  expect(printed()).toContain("held-out answers 1/1 correct");
  expect(printed()).toContain("unwanted suggestions untested");
  expect(printed()).not.toContain("0/0");
});
