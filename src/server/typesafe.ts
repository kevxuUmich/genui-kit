import { APIUserAbortError, TypeSafeClient, type TypeSafeClientConfig } from "@typesafe-ai/sdk";
import type { ClassifyAnswer, ClassifyInput, Classifier, Ctx } from "./bindings";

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

export function typesafeClassifier(options: TypesafeOptions = {}): Classifier {
  let client: TypeSafeClient | undefined;
  const hasKey = () => (options.apiKey ?? readEnv("TYPESAFE_API_KEY")).trim() !== "";
  return {
    maxOptions: 255,
    async classify(input: ClassifyInput, ctx: Ctx): Promise<ClassifyAnswer | null> {
      if (!client && !hasKey()) return null;
      client ??= new TypeSafeClient(clientConfig(options));
      const criteria: Record<string, string> = Object.fromEntries(input.options.map((option) => [option.name, option.definition] as const));
      criteria["none"] = input.none;
      try {
        const res = await client.systemOne(
          { state: input.text, questions: { action: { type: "choice", instructions: input.question, criteria } } },
          { signal: ctx.signal },
        );
        const { probabilities, confidence } = res.answers.action;
        return { probabilities: { ...probabilities }, model: res.model, confidence };
      } catch (error) {
        if (error instanceof APIUserAbortError) return null;
        throw error;
      }
    },
  };
}
