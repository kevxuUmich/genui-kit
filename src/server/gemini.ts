import type { ClassifyAnswer, ClassifyInput, Classifier, Ctx, Picker } from "./bindings";
import { criteriaOf, picksOf, questionsOf, type Question } from "./choices";

export type GeminiOptions = { apiKey?: string; model?: string; timeoutMs?: number };

const DECISIONS_URL = "https://generativelanguage.googleapis.com/v1beta/decisions";
const MODEL = "gemini-decision-2";
const environment = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const readEnv = (name: string) => environment?.[name]?.trim() ?? "";

type DecisionsBody = { answers?: Record<string, { choice?: unknown; probabilities?: unknown } | undefined>; prompt_feedback?: { block_reason?: string } };

function nothingFrom(body: DecisionsBody, what: string): Error {
  const blocked = body.prompt_feedback?.block_reason;
  return new Error(`Gemini Decisions gave no valid ${what}${blocked ? `, blocked for ${blocked}` : ""}.`);
}

function probabilitiesOf(body: DecisionsBody, input: ClassifyInput): Record<string, number> {
  const asked = new Set(["none", ...input.options.map((option) => option.name)]);
  const probabilities = body.answers?.["action"]?.probabilities;
  const entries: [string, unknown][] = typeof probabilities === "object" && probabilities !== null ? Object.entries(probabilities) : [];
  const known = (entry: [string, unknown]): entry is [string, number] => asked.has(entry[0]) && typeof entry[1] === "number" && entry[1] >= 0 && entry[1] <= 1;
  if (entries.length > 0 && entries.every(known)) return Object.fromEntries(entries);
  throw nothingFrom(body, "probabilities for the action");
}

async function ask(options: GeminiOptions, input: string, questions: Record<string, Question>, ctx: Ctx): Promise<DecisionsBody | null> {
  const apiKey = (options.apiKey ?? readEnv("GEMINI_API_KEY")).trim();
  if (apiKey === "") return null;
  const signal = AbortSignal.any([ctx.signal, AbortSignal.timeout(options.timeoutMs ?? 2500)]);
  try {
    const response = await fetch(DECISIONS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ model: options.model ?? MODEL, input, questions }),
      signal,
    });
    if (!response.ok) {
      const { status } = response;
      throw Object.assign(new Error(`Gemini Decisions answered ${String(status)}: ${(await response.text()).slice(0, 300)}`), { status });
    }
    return (await response.json()) as DecisionsBody;
  } catch (error) {
    if (ctx.signal.aborted) return null;
    throw error;
  }
}

export function geminiClassifier(options: GeminiOptions = {}): Classifier {
  return {
    maxOptions: 255,
    async classify(input: ClassifyInput, ctx: Ctx): Promise<ClassifyAnswer | null> {
      const criteria = { ...criteriaOf(input.options), none: input.none };
      const body = await ask(options, input.text, { action: { type: "choice", instructions: input.question, criteria } }, ctx);
      return body && { probabilities: probabilitiesOf(body, input), model: options.model ?? MODEL };
    },
  };
}

export function geminiPicker(options: GeminiOptions = {}): Picker {
  return async (input, ctx) => {
    const body = await ask(options, input.text, questionsOf(input), ctx);
    if (!body) return null;
    const picks = picksOf(input, body.answers);
    if (Object.keys(picks).length === 0) throw nothingFrom(body, "picks");
    return picks;
  };
}
