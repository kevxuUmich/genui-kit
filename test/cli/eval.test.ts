import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readArgs } from "../../src/cli/args";
import { runEval } from "../../src/cli/eval";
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
  expect(printed()).not.toMatch(/expected|margin under/);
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

test("--fill reports each field and the pass rate", async () => {
  const writer: Writer = {
    entities: () => Promise.resolve({ to: ["dana"], attachment: ["the q3 deck"] }),
    texts: () => Promise.resolve({ subject: "Q3 deck", body: "Here it is." }),
  };
  expect(await runEval({ config: CONFIG, online: false, minMargin: MIN, fill: FILL }, { write: writer, out })).toBe(0);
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
  for (const argv of [[], ["run"], ["eval", "extra"], ["eval", "--min-margin", "x"], ["eval", "--min-margin", "1.5"], ["eval", "--nope"]]) {
    expect(readArgs(argv)).toMatchObject({ code: 2, print: expect.stringContaining("Usage: genui eval") as unknown });
  }
  expect(readArgs(["--help"])).toMatchObject({ code: 0, print: expect.stringContaining("Usage: genui eval") as unknown });
});
