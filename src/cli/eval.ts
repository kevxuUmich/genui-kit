import { dirname, join, resolve } from "node:path";
import { createOfflineMatcher, thresholdsFor, words, type Decision, type GenuiConfig } from "../core";
import { classifyInput, type ClassifyAnswer, type Classifier, type Ctx, type Writer } from "../server";
import { runFill } from "./fill-eval";
import { CannotRun, importOr, loadConfig, messageOf, readCases, type Case } from "./load";
import { caseTable, type Row } from "./print";

export type EvalOptions = { config: string; cases?: string; online: boolean; minMargin: number; fill?: string };
export type EvalDeps = { classify?: Classifier; write?: Writer; out?: (line: string) => void };

type Out = (line: string) => void;
type Decider = (text: string) => Promise<Decision>;
type Answered = Row & { decision: Decision };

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
    const [top] = Object.entries(answer.probabilities).sort((a, b) => b[1] - a[1]);
    return { action: top?.[0] ?? "none", probabilities: answer.probabilities, source: "model", model: answer.model };
  };
}

async function defaultClassifier(): Promise<Classifier> {
  if (!process.env["TYPESAFE_API_KEY"]?.trim()) {
    throw new CannotRun("--online asks the decision model, which reads TYPESAFE_API_KEY, and it is not set: set it, or leave out --online to run offline.");
  }
  const { typesafeClassifier } = await importOr(() => import("../server/typesafe"), "--online needs @typesafe-ai/sdk: npm install @typesafe-ai/sdk@~0.7.0");
  return typesafeClassifier({ timeoutMs: ONLINE_TIMEOUT_MS });
}

function pinCases(config: GenuiConfig): Case[] {
  return Object.entries(config.actions).flatMap(([action, spec]) =>
    (spec.pins ?? []).flatMap((pin) => {
      const pinned = new Set(words(pin));
      const followed = spec.examples
        .map((example) => words(example).filter((word) => !pinned.has(word)))
        .filter((rest) => rest.length > 0)
        .map((rest) => `${pin} ${rest.join(" ")}`);
      return [pin, ...new Set(followed)].map((text) => ({ text, expect: action }));
    }),
  );
}

const exampleCases = (config: GenuiConfig): Case[] =>
  Object.entries(config.actions).flatMap(([action, spec]) => spec.examples.map((text) => ({ text, expect: action })));

async function answerAll(cases: Case[], decide: Decider): Promise<Answered[]> {
  const rows: Answered[] = [];
  for (const each of cases) {
    const decision = await decide(each.text);
    const p = decision.probabilities[decision.action] ?? 0;
    const others = Object.entries(decision.probabilities).filter(([name]) => name !== decision.action);
    const margin = p - Math.max(0, ...others.map(([, other]) => other));
    rows.push({ ...each, action: decision.action, p, margin, model: decision.model ?? decision.source, decision });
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
  const floor = floorOf(held).toFixed(2);
  out(`floor ${floor}: the lowest commitAt at which no held-out case commits to a wrong action`);
  for (const model of uncalibrated(config, all)) {
    out(`${model} is uncalibrated: the config has no thresholds.models["${model}"], so it decides on thresholds.model. Set its commitAt from the floor above and a shadow run in the app.`);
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
  const counted = [...heldRows, ...pinRows];
  const failing = counted.filter((row) => row.action !== row.expect || (minMargin !== null && row.margin < minMargin));
  if (options.online) reportOnline(config, heldRows, [...counted, ...exampleRows], out);
  const total = String(counted.length);
  out(failing.length > 0 ? `${String(failing.length)} of ${total} cases fail` : `${total} cases pass${options.online ? "" : " offline, which checks answers only"}`);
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
    const decide = options.online ? modelDecider(config, deps.classify ?? (await defaultClassifier())) : offlineDecider(config);
    const failed = await decideEval(config, held, decide, options, out);
    if (options.fill !== undefined) await runFill(config, resolve(options.fill), deps.write, out);
    return failed ? 1 : 0;
  } catch (error) {
    if (!(error instanceof CannotRun)) throw error;
    out(error.message);
    return 2;
  }
}
