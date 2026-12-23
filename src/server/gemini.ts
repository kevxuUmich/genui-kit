import type { ClassifyAnswer, ClassifyInput, Classifier, Ctx } from "./bindings";

export type GeminiOptions = { apiKey?: string; model?: string; timeoutMs?: number };

const DECISIONS_URL = "https://generativelanguage.googleapis.com/v1beta/decisions";
const environment = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const readEnv = (name: string) => environment?.[name]?.trim() ?? "";

type Asked = { apiKey: string; model: string; signal: AbortSignal };
type DecisionsBody = { answers?: { action?: { probabilities?: unknown } }; prompt_feedback?: { block_reason?: string } };

function probabilitiesOf(body: DecisionsBody, input: ClassifyInput): Record<string, number> {
  const asked = new Set(["none", ...input.options.map((option) => option.name)]);
  const probabilities = body.answers?.action?.probabilities;
  const entries: [string, unknown][] = typeof probabilities === "object" && probabilities !== null ? Object.entries(probabilities) : [];
  const known = (entry: [string, unknown]): entry is [string, number] => asked.has(entry[0]) && typeof entry[1] === "number" && entry[1] >= 0 && entry[1] <= 1;
  if (entries.length > 0 && entries.every(known)) return Object.fromEntries(entries);
  const blocked = body.prompt_feedback?.block_reason;
  throw new Error(`Gemini Decisions gave no valid probabilities for the action${blocked ? `, blocked for ${blocked}` : ""}.`);
}

async function ask(input: ClassifyInput, { apiKey, model, signal }: Asked): Promise<Record<string, number>> {
  const criteria: Record<string, string> = Object.fromEntries(input.options.map((option) => [option.name, option.definition] as const));
  criteria["none"] = input.none;
  const response = await fetch(DECISIONS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ model, input: input.text, questions: { action: { type: "choice", instructions: input.question, criteria } } }),
    signal,
  });
  if (!response.ok) {
    const { status } = response;
    throw Object.assign(new Error(`Gemini Decisions answered ${String(status)}: ${(await response.text()).slice(0, 300)}`), { status });
  }
  return probabilitiesOf((await response.json()) as DecisionsBody, input);
}

export function geminiClassifier(options: GeminiOptions = {}): Classifier {
  const model = options.model ?? "gemini-decision-2";
  return {
    maxOptions: 255,
    async classify(input: ClassifyInput, ctx: Ctx): Promise<ClassifyAnswer | null> {
      const apiKey = (options.apiKey ?? readEnv("GEMINI_API_KEY")).trim();
      if (apiKey === "") return null;
      const signal = AbortSignal.any([ctx.signal, AbortSignal.timeout(options.timeoutMs ?? 2500)]);
      try {
        return { probabilities: await ask(input, { apiKey, model, signal }), model };
      } catch (error) {
        if (ctx.signal.aborted) return null;
        throw error;
      }
    },
  };
}
