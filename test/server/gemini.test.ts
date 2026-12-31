import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ClassifyInput, PickInput } from "../../src/server";
import { geminiClassifier, geminiPicker } from "../../src/server/gemini";
import { testCtx } from "./request";

const input: ClassifyInput = {
  question: "What is the person asking the assistant to do?",
  none: "Too short, unclear, or none of these yet",
  options: [
    { name: "send_email", definition: "Sending an email to someone" },
    { name: "post_message", definition: "Posting a message to a team chat channel" },
  ],
  text: "email nora the q3 deck",
};
const probabilities = { none: 0.07, post_message: 0.12, send_email: 0.81 };
const answered = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const choice = { answers: { action: { type: "choice", choice: "send_email", probabilities, confidence: 0.81 } }, usage: { total_output_tokens: 0 } };
const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const ctx = testCtx();

beforeEach(() => {
  fetch.mockReset().mockImplementation(() => Promise.resolve(answered(choice)));
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("GEMINI_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const sent = () => {
  const [url, init] = fetch.mock.lastCall ?? ["", {}];
  return { url, method: init.method, headers: init.headers, body: JSON.parse(init.body as string) as unknown };
};

test("one choice question over every action and none, with the key in a header", async () => {
  const classifier = geminiClassifier({ apiKey: "g-test" });
  expect(classifier.maxOptions).toBe(255);
  await classifier.classify(input, ctx);
  expect(sent()).toEqual({
    url: "https://generativelanguage.googleapis.com/v1beta/decisions",
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": "g-test" },
    body: {
      model: "gemini-decision-2",
      input: input.text,
      questions: {
        action: {
          type: "choice",
          instructions: input.question,
          criteria: { send_email: "Sending an email to someone", post_message: "Posting a message to a team chat channel", none: input.none },
        },
      },
    },
  });
});

test("the answer is the probabilities and the model asked, which the response does not name", async () => {
  expect(await geminiClassifier({ apiKey: "g-test" }).classify(input, ctx)).toEqual({ probabilities, model: "gemini-decision-2" });
  expect(await geminiClassifier({ apiKey: "g-test", model: "gemini-decision-1" }).classify(input, ctx)).toEqual({ probabilities, model: "gemini-decision-1" });
  expect(sent().body).toMatchObject({ model: "gemini-decision-1" });
});

test("a key left out is read from GEMINI_API_KEY, and without one it declines unasked", async () => {
  expect(await geminiClassifier().classify(input, ctx)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  vi.stubEnv("GEMINI_API_KEY", " g-from-env ");
  await geminiClassifier().classify(input, ctx);
  expect(sent().headers).toMatchObject({ "x-goog-api-key": "g-from-env" });
});

test("an abort declines, and a timeout throws so the route logs it", async () => {
  fetch.mockImplementation((_, init) => new Promise((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => {
      reject(init.signal?.reason as Error);
    });
  }));
  const controller = new AbortController();
  const asked = geminiClassifier({ apiKey: "g-test" }).classify(input, { ...ctx, signal: controller.signal });
  controller.abort();
  expect(await asked).toBeNull();
  await expect(geminiClassifier({ apiKey: "g-test", timeoutMs: 5 }).classify(input, ctx)).rejects.toMatchObject({ name: "TimeoutError" });
});

test("a refusal, a blocked input or probabilities it did not ask for throw", async () => {
  const classifier = geminiClassifier({ apiKey: "g-test" });
  fetch.mockResolvedValueOnce(answered({ error: { code: 400, message: "API key not valid." } }, 400));
  await expect(classifier.classify(input, ctx)).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/answered 400: .*API key not valid/u) as string });
  fetch.mockResolvedValueOnce(answered({ answers: {}, prompt_feedback: { block_reason: "safety" } }));
  await expect(classifier.classify(input, ctx)).rejects.toThrow("blocked for safety");
  for (const wrong of [{}, { invented: 0.9, none: 0.1 }, { none: 1.2 }, { none: "0.5" }]) {
    fetch.mockResolvedValueOnce(answered({ answers: { action: { type: "choice", probabilities: wrong } } }));
    await expect(classifier.classify(input, ctx)).rejects.toThrow("no valid probabilities");
  }
});

const picking: PickInput = {
  text: "{\"tool\":\"book_room\"}",
  questions: [
    { field: "naïve.name", question: "Which part shows the name?", options: [{ name: "row", definition: "One detail" }, { name: "title", definition: "Shown large" }] },
    { field: "note", question: "Which part shows the note?", options: [{ name: "line", definition: "Short" }, { name: "note", definition: "Long" }] },
  ],
};

test("a picker asks one numbered question per field, since a field's own name may not be allowed", async () => {
  fetch.mockResolvedValueOnce(answered({ answers: { q0: { type: "choice", choice: "title" }, q1: { type: "choice", choice: "line" } } }));
  expect(await geminiPicker({ apiKey: "g-test" })(picking, ctx)).toEqual({ "naïve.name": "title", note: "line" });
  expect(sent().body).toEqual({
    model: "gemini-decision-2",
    input: picking.text,
    questions: {
      q0: { type: "choice", instructions: "Which part shows the name?", criteria: { row: "One detail", title: "Shown large" } },
      q1: { type: "choice", instructions: "Which part shows the note?", criteria: { line: "Short", note: "Long" } },
    },
  });
});

test("a picker keeps the answers it got, throws when there are none, and declines without a key", async () => {
  fetch.mockResolvedValueOnce(answered({ answers: { q1: { choice: "note" } } }));
  expect(await geminiPicker({ apiKey: "g-test" })(picking, ctx)).toEqual({ note: "note" });
  fetch.mockResolvedValueOnce(answered({ prompt_feedback: { block_reason: "safety" } }));
  await expect(geminiPicker({ apiKey: "g-test" })(picking, ctx)).rejects.toThrow("no valid picks, blocked for safety");
  expect(await geminiPicker()(picking, ctx)).toBeNull();
});
