import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { normalise, type GenuiConfig } from "@kevinxu-cmd/genui-kit";
import { createHandler, type ClassifyAnswer, type Classifier, type Writer, type WriterInput } from "@kevinxu-cmd/genui-kit/server";
import { claudeWriter } from "@kevinxu-cmd/genui-kit/server/claude";
import { geminiClassifier } from "@kevinxu-cmd/genui-kit/server/gemini";
import { typesafeClassifier } from "@kevinxu-cmd/genui-kit/server/typesafe";
import { demoBindings } from "../src/bindings";
import config from "../src/genui.config";
import { dayOf } from "../src/pace/take";
import type { Recordings } from "../src/recordings/bindings";
import { SCENE_MESSAGES, SCENE_TEXTS } from "../src/scenes/script";
import { PHRASES, TENTATIVE_TEXT } from "../src/screens/phrases";

type Deps = { classify: Classifier; write: Writer; now: Date };
type Answer = Recordings["answers"][string];

const { actions }: GenuiConfig = config;
const WRITE_MODEL = "claude-haiku-5-5";
const ROUTE = "https://record.invalid/api/genui";

export const wordingOf = ({ question, none, actions }: GenuiConfig): string =>
  createHash("sha256").update(JSON.stringify([question, none, actions])).digest("hex").slice(0, 12);

function inWholePercents(answer: ClassifyAnswer): ClassifyAnswer {
  const rounded = Object.entries(answer.probabilities).map(([id, p]) => [id, Math.round(p * 100) / 100] as const);
  return { ...answer, probabilities: Object.fromEntries(rounded.filter(([, p]) => p > 0)) };
}

export async function record(messages: string[], deps: Deps, passing: string[] = []): Promise<Recordings> {
  const decisions = new Map<string, ClassifyAnswer>();
  const named = new Map<string, Record<string, string[]>>();
  const wrote = new Map<string, Record<string, string>>();
  const owed = new Map<string, number>();
  const owe = (key: string, change: number) => owed.set(key, (owed.get(key) ?? 0) + change);
  const kept = async <V extends object>(store: Map<string, V>, { text, action, fields }: WriterInput, writing: Promise<V | null>): Promise<V | null> => {
    const key = normalise(text);
    owe(key, 1);
    const answer = await writing;
    const specs = actions[action.id]?.fields ?? {};
    if (!answer || fields.some(({ name }) => specs[name]?.required === true && !(name in answer))) return answer;
    store.set(key, answer);
    owe(key, -1);
    return answer;
  };
  const classify: Classifier = {
    maxOptions: deps.classify.maxOptions,
    classify: async (input, ctx) => {
      const answer = await deps.classify.classify(input, ctx);
      if (answer) decisions.set(normalise(input.text), inWholePercents(answer));
      return answer;
    },
  };
  const write: Writer = {
    entities: (input, ctx) => kept(named, input, deps.write.entities(input, ctx)),
    texts: (input, ctx) => kept(wrote, input, deps.write.texts(input, ctx)),
  };
  const bindings = demoBindings({ identify: () => ({ org: "demo", user: "recorder" }), origins: () => true, classify, write });
  const route = createHandler(config, { ...bindings, rateLimit: () => Promise.resolve(null), now: () => deps.now });
  const post = async (body: object): Promise<Response> => {
    const response = await route(new Request(ROUTE, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    if (!response.ok) throw new Error(`The route answered ${String(response.status)} to ${JSON.stringify(body)}.`);
    return response;
  };

  const filled = new Set(messages.map(normalise));
  const texts = [...new Map([...messages, ...passing].map((text) => [normalise(text), text])).values()];
  for (const text of texts) {
    const { decision } = (await (await post({ op: "decide", text, timeZone: "UTC" })).json()) as { decision: { action: string } };
    if (!filled.has(normalise(text)) || decision.action === "none") continue;
    owe(normalise(text), 0);
    await (await post({ op: "fill", text, action: decision.action, timeZone: "UTC" })).text();
  }

  const answers: Record<string, Answer> = {};
  const missing: string[] = [];
  for (const text of texts) {
    const key = normalise(text);
    const decision = decisions.get(key);
    const entities = named.get(key);
    const said = wrote.get(key);
    const wordless = filled.has(key) && owed.get(key) !== 0;
    if (!decision || wordless) missing.push(text);
    else answers[key] = { decision, ...(filled.has(key) && entities ? { entities } : {}), ...(filled.has(key) && said ? { texts: said } : {}) };
  }
  if (missing.length > 0) throw new Error(`Nothing to record for ${missing.map((text) => JSON.stringify(text)).join(", ")}; nothing was written.`);
  const models = [...new Set([...decisions.values()].map((answer) => answer.model))];
  return { source: "recorded", recordedAt: dayOf(deps.now), wording: wordingOf(config), models: { decide: models.join(", "), write: WRITE_MODEL }, answers };
}

async function main(): Promise<void> {
  const classify = process.env["GEMINI_API_KEY"] ? geminiClassifier() : typesafeClassifier();
  const recorded = await record([...SCENE_MESSAGES, ...PHRASES], { classify, write: claudeWriter({ model: WRITE_MODEL }), now: new Date() }, [...SCENE_TEXTS, TENTATIVE_TEXT]);
  writeFileSync(new URL("../src/recordings/recordings.json", import.meta.url), `${JSON.stringify(recorded, null, 2)}\n`);
  console.log(`Recorded ${String(Object.keys(recorded.answers).length)} answers from ${recorded.models.decide ?? ""} and ${recorded.models.write ?? ""}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
