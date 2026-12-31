import { APIUserAbortError, TypeSafeClient, type TypeSafeClientConfig } from "@typesafe-ai/sdk";
import type { ClassifyAnswer, ClassifyInput, Classifier, Ctx, Picker } from "./bindings";
import { criteriaOf, picksOf, questionsOf, type Question } from "./choices";

export type TypesafeOptions = { apiKey?: string; baseURL?: string; model?: string; timeoutMs?: number };

const environment = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const readEnv = (name: string) => environment?.[name]?.trim() ?? "";

function clientConfig(options: TypesafeOptions): TypeSafeClientConfig {
  const config: TypeSafeClientConfig = {};
  if (options.apiKey !== undefined) config.apiKey = options.apiKey;
  if (options.baseURL !== undefined) config.baseURL = options.baseURL;
  if (options.model !== undefined) config.defaultModel = options.model;
  return { ...config, timeout: options.timeoutMs ?? 2500, retry: { maxRetries: 0 } };
}

function asker(options: TypesafeOptions) {
  let client: TypeSafeClient | undefined;
  const hasKey = () => (options.apiKey ?? readEnv("TYPESAFE_API_KEY")).trim() !== "";
  return async <Name extends string>(state: string, questions: Record<Name, Question>, ctx: Ctx) => {
    if (!client && !hasKey()) return null;
    client ??= new TypeSafeClient(clientConfig(options));
    try {
      return await client.systemOne({ state, questions }, { signal: ctx.signal });
    } catch (error) {
      if (error instanceof APIUserAbortError) return null;
      throw error;
    }
  };
}

export function typesafeClassifier(options: TypesafeOptions = {}): Classifier {
  const ask = asker(options);
  return {
    maxOptions: 255,
    async classify(input: ClassifyInput, ctx: Ctx): Promise<ClassifyAnswer | null> {
      const criteria = { ...criteriaOf(input.options), none: input.none };
      const res = await ask(input.text, { action: { type: "choice", instructions: input.question, criteria } }, ctx);
      if (!res) return null;
      const { probabilities, confidence } = res.answers.action;
      return { probabilities: { ...probabilities }, model: res.model, confidence };
    },
  };
}

export function typesafePicker(options: TypesafeOptions = {}): Picker {
  const ask = asker(options);
  return async (input, ctx) => {
    const res = await ask(input.text, questionsOf(input), ctx);
    return res && picksOf(input, res.answers);
  };
}
