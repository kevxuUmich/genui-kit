import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ClassifyInput } from "../../src/server";
import { typesafeClassifier, typesafePicker } from "../../src/server/typesafe";
import { testCtx } from "./request";

const sdk = vi.hoisted(() => {
  class TypeSafeError extends Error {}
  class APIUserAbortError extends TypeSafeError {}
  const systemOne = vi.fn<(request: unknown, options: unknown) => Promise<unknown>>();
  const configs: unknown[] = [];
  class TypeSafeClient {
    systemOne = systemOne;
    constructor(config: unknown) {
      configs.push(config);
    }
  }
  return { TypeSafeClient, TypeSafeError, APIUserAbortError, systemOne, configs };
});
vi.mock("@typesafe-ai/sdk", () => ({ TypeSafeClient: sdk.TypeSafeClient, TypeSafeError: sdk.TypeSafeError, APIUserAbortError: sdk.APIUserAbortError }));

const input: ClassifyInput = {
  question: "What is the person asking the assistant to do?",
  none: "Too short, unclear, or none of these yet",
  options: [
    { name: "send_email", definition: "Sending an email to someone" },
    { name: "post_message", definition: "Posting a message to a team chat channel" },
  ],
  text: "email nora the q3 deck",
};
const probabilities = { send_email: 0.81, post_message: 0.12, none: 0.07 };
const answer = { model: "jev-1", answers: { action: { type: "choice", choice: "send_email", confidence: 0.64, probabilities } }, usage: {} };
const ctx = testCtx();

beforeEach(() => {
  sdk.systemOne.mockReset().mockResolvedValue(answer);
  sdk.configs.length = 0;
  vi.stubEnv("TYPESAFE_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

test("one choice over every action and none, with no retries and a 2.5s timeout", async () => {
  const classifier = typesafeClassifier({ apiKey: "ts-test" });
  expect(classifier.maxOptions).toBe(255);
  await classifier.classify(input, ctx);
  await classifier.classify(input, ctx);
  expect(sdk.configs).toEqual([{ apiKey: "ts-test", timeout: 2500, retry: { maxRetries: 0 } }]);
  expect(sdk.systemOne).toHaveBeenCalledWith(
    {
      state: input.text,
      questions: {
        action: {
          type: "choice",
          instructions: input.question,
          criteria: { send_email: "Sending an email to someone", post_message: "Posting a message to a team chat channel", none: input.none },
        },
      },
    },
    { signal: ctx.signal },
  );
});

test("the answer is the probabilities and the model id, with confidence kept apart", async () => {
  const classifier = typesafeClassifier({ apiKey: "ts-test" });
  expect(await classifier.classify(input, ctx)).toEqual({ probabilities, model: "jev-1", confidence: 0.64 });
});

test("an abort or a missing key declines", async () => {
  expect(await typesafeClassifier().classify(input, ctx)).toBeNull();
  expect(sdk.configs).toEqual([]);
  sdk.systemOne.mockRejectedValueOnce(new sdk.APIUserAbortError("aborted"));
  expect(await typesafeClassifier({ apiKey: "ts-test" }).classify(input, ctx)).toBeNull();
});

test("a key, an address and a model left out are read by the SDK, and other failures throw", async () => {
  vi.stubEnv("TYPESAFE_API_KEY", "ts-from-env");
  const classifier = typesafeClassifier({ model: "jev-2", timeoutMs: 1800 });
  await classifier.classify(input, ctx);
  expect(sdk.configs).toEqual([{ defaultModel: "jev-2", timeout: 1800, retry: { maxRetries: 0 } }]);
  sdk.systemOne.mockRejectedValueOnce(new sdk.TypeSafeError("boom"));
  await expect(classifier.classify(input, ctx)).rejects.toThrow("boom");
});

test("a picker asks one numbered question per field and maps the answers back", async () => {
  sdk.systemOne.mockResolvedValue({ model: "jev-1", answers: { q0: { type: "choice", choice: "title" } } });
  const questions = ["place", "note"].map((field) => ({ field, question: `Which part shows the ${field}?`, options: [{ name: "row", definition: "One detail" }, { name: "title", definition: "Shown large" }] }));
  expect(await typesafePicker({ apiKey: "ts-test" })({ text: "{}", questions }, ctx)).toEqual({ place: "title" });
  const criteria = { row: "One detail", title: "Shown large" };
  expect(sdk.systemOne).toHaveBeenCalledWith({ state: "{}", questions: { q0: { type: "choice", instructions: "Which part shows the place?", criteria }, q1: { type: "choice", instructions: "Which part shows the note?", criteria } } }, { signal: ctx.signal });
  expect(await typesafePicker()({ text: "{}", questions }, ctx)).toBeNull();
});
