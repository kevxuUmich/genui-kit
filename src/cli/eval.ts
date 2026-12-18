import { dirname, join, resolve } from "node:path";
import { createOfflineMatcher, thresholdsFor, type Decision, type GenuiConfig } from "../core";
import { classifyInput, type ClassifyAnswer, type Classifier, type Ctx, type Writer } from "../server";
import type { Provider } from "./args";
import { readFillCases, runFill } from "./fill-eval";
import { CannotRun, importOr, loadConfig, messageOf, pinCases, readCases, type Case } from "./load";
import { heldSummary, latencyLine, type Answered } from "./metrics";
import { caseTable, type Row } from "./print";

export type EvalOptions = { config: string; cases?: string; online: boolean; provider?: Provider; minMargin: number; fill?: string };
export type EvalDeps = { classify?: Classifier; write?: Writer; out?: (line: string) => void };

type Out = (line: string) => void;
type Decider = (text: string) => Promise<Decision>;

const ONLINE_TIMEOUT_MS = 15_000;

const evalCtx = (): Ctx => ({
  request: new Request("http://localhost/genui-eval"),
  signal: new AbortController().signal,
  org: "genui-eval",
  user: "genui-eval",
  timeZone: "UTC",
  now: new Date(),
  key: "",
  setHeader: () => undefined,
});

function offlineDecider(config: GenuiConfig): Decider {
  const match = createOfflineMatcher(config);
  return (text) => Promise.resolve(match(text));
}

function modelDecider(config: GenuiConfig, classifier: Classifier): Decider {
  return async (text) => {
    let answer: ClassifyAnswer | null;
    try {
      answer = await classifier.classify(classifyInput(config, text), evalCtx());
    } catch (error) {
      throw new CannotRun(`The decision model failed on "${text}": ${messageOf(error)}`);
    }
    if (!answer) throw new CannotRun(`The decision model gave no answer for "${text}".`);
    const scores = Object.entries(answer.probabilities);
    const [top] = scores.sort((a, b) => b[1] - a[1]);
    const valid = scores.every(([name, p]) => (name === "none" || Object.hasOwn(config.actions, name)) && Number.isFinite(p) && p >= 0 && p <= 1);
    if (!valid || !top || top[1] === 0) throw new CannotRun(`The decision model returned invalid probabilities for "${text}".`);
    return { action: top[0], probabilities: answer.probabilities, source: "model", model: answer.model };
  };
}

const CLASSIFIERS: Record<Provider, { key: string; load: () => Promise<Classifier> }> = {
  typesafe: {
    key: "TYPESAFE_API_KEY",
    load: async () => {
      const { typesafeClassifier } = await importOr(() => import("../server/typesafe"), "--online needs @typesafe-ai/sdk: npm install @typesafe-ai/sdk@~0.7.0");
      return typesafeClassifier({ timeoutMs: ONLINE_TIMEOUT_MS });
    },
  },
  gemini: { key: "GEMINI_API_KEY", load: async () => (await import("../server/gemini")).geminiClassifier({ timeoutMs: ONLINE_TIMEOUT_MS }) },
};

async function defaultClassifier(provider: Provider): Promise<Classifier> {
  const { key, load } = CLASSIFIERS[provider];
  if (!process.env[key]?.trim()) {
    throw new CannotRun(`--online asks the decision model, which reads ${key}, and it is not set: set it, or leave out --online to run offline.`);
  }
  return load();
}

const exampleCases = (config: GenuiConfig): Case[] =>
  Object.entries(config.actions).flatMap(([action, spec]) => spec.examples.map((text) => ({ text, expect: action })));

async function answerAll(cases: Case[], decide: Decider): Promise<Answered[]> {
  const rows: Answered[] = [];
  for (const each of cases) {
    const start = performance.now();
    const decision = await decide(each.text);
    const ms = performance.now() - start;
    const p = decision.probabilities[decision.action] ?? 0;
    const others = Object.entries(decision.probabilities).filter(([name]) => name !== decision.action);
    const margin = p - Math.max(0, ...others.map(([, other]) => other));
    rows.push({ ...each, action: decision.action, p, margin, model: decision.model ?? decision.source, decision, ms });
  }
  return rows;
}

function floorOf(rows: Row[]): number {
  const highest = Math.max(-1, ...rows.filter((row) => row.action !== row.expect && row.action !== "none").map((row) => row.p));
  let cents = 0;
  while (cents / 100 <= highest) cents += 1;
  return cents / 100;
}

const uncalibrated = (config: GenuiConfig, rows: Answered[]) => [
  ...new Set(rows.filter((row) => !thresholdsFor(config, row.decision).calibrated).map((row) => row.model)),
];

function reportOnline(config: GenuiConfig, held: Answered[], all: Answered[], out: Out): void {
  const floor = floorOf(held);
  if (floor > 1) out("no safe floor for commitAt because a wrong action scored 1.00");
  else out(`floor ${floor.toFixed(2)} for a shared commitAt above every wrong held-out action score`);
  out(latencyLine(all.map((row) => row.ms)));
  for (const model of uncalibrated(config, all)) {
    out(`${model} is uncalibrated: the config has no thresholds.models["${model}"], so it decides on thresholds.model. Check its scores in a shadow run before setting commitAt.`);
  }
}

async function decideEval(config: GenuiConfig, held: Case[], decide: Decider, options: EvalOptions, out: Out): Promise<boolean> {
  const minMargin = options.online ? options.minMargin : null;
  const heldRows = await answerAll(held, decide);
  const pinRows = await answerAll(pinCases(config), decide);
  const exampleRows = await answerAll(exampleCases(config), decide);
  const table = caseTable([
    { title: "held-out cases", rows: heldRows, minMargin },
    { title: "pins", rows: pinRows, minMargin },
    { title: "examples, reported apart and never counted", rows: exampleRows, minMargin: null },
  ]);
  out(table.join("\n"));
  out(heldSummary(config, heldRows));
  const counted = [...heldRows, ...pinRows];
  const failing = counted.filter((row) => row.action !== row.expect || (minMargin !== null && row.margin < minMargin));
  if (options.online) reportOnline(config, heldRows, [...counted, ...exampleRows], out);
  const total = `${String(counted.length)} ${counted.length === 1 ? "case" : "cases"}`;
  const pass = counted.length === 1 ? "passes" : "pass";
  const fail = failing.length === 1 ? "fails" : "fail";
  out(failing.length > 0 ? `${String(failing.length)} of ${total} ${fail}` : `${total} ${pass}${options.online ? "" : " offline, which checks answers only"}`);
  return failing.length > 0;
}

export async function runEval(options: EvalOptions, deps: EvalDeps = {}): Promise<number> {
  const out =
    deps.out ??
    ((line: string) => {
      console.log(line);
    });
  try {
    const path = resolve(options.config);
    const config = await loadConfig(path);
    const held = await readCases(resolve(options.cases ?? join(dirname(path), "genui.eval.json")), config);
    const fill = options.fill === undefined ? undefined : await readFillCases(resolve(options.fill), config);
    const decide = options.online ? modelDecider(config, deps.classify ?? (await defaultClassifier(options.provider ?? "typesafe"))) : offlineDecider(config);
    const failed = await decideEval(config, held, decide, options, out);
    const fillFailed = fill !== undefined && await runFill(config, fill, deps.write, out);
    return failed || fillFailed ? 1 : 0;
  } catch (error) {
    if (!(error instanceof CannotRun)) throw error;
    out(error.message);
    return 2;
  }
}
