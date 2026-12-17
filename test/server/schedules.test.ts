import { setImmediate as nextTurn } from "node:timers/promises";
import { afterEach, expect, test, vi } from "vitest";
import type { Candidate } from "../../src/core";
import { createHandler, WriterAuthError, type ClassifyAnswer, type Writer } from "../../src/server";
import { config } from "../fixtures/config";
import { gate, schedules } from "../schedule";
import { bindings, classifier, fill, lines, post, stubLookups } from "./request";

const text = "email dana the notes";
const draft = () => fill(text, "send_email");
const current: Candidate = { id: "new", label: "Dana", detail: "", value: "new@example.org" };
const old = { ...current, id: "old", value: "old@example.org" };
const subject = { subject: "Notes", body: "See attached" };
const names = { to: ["Dana"] };
const writer = { entities: async () => names, texts: async () => subject } satisfies Writer;
const lookup = { ...stubLookups, contact: async () => [current] };

afterEach(() => { vi.restoreAllMocks(); });

test.each(schedules("canceled", "current"))("only live answers enter the server caches after $name", async ({ order }) => {
  const model = gate<ClassifyAnswer>();
  const context = gate<string>();
  const classify = vi.fn(async (): Promise<ClassifyAnswer> => ({ probabilities: { send_email: 1 }, model: "current" })).mockImplementationOnce(model.wait);
  const calendar = vi.fn(async () => "current").mockImplementationOnce(context.wait);
  const handle = createHandler(config, bindings({ classify: classifier(classify), context: { create_event: calendar } }));
  const ask = (signal = new AbortController().signal) => Promise.all([
    handle(post({ op: "decide", text, timeZone: "America/New_York" }, { signal })),
    handle(post({ op: "context", action: "create_event", query: { date: "Friday" }, timeZone: "America/New_York" }, { signal })),
  ]);
  const controller = new AbortController();
  const pending = ask(controller.signal);
  await Promise.all([model.started, context.started]);
  controller.abort();
  for (const step of order) {
    if (step === "current") await ask();
    else {
      model.resolve({ probabilities: { post_message: 1 }, model: "old" });
      context.resolve("old");
      await pending;
    }
  }
  const [answer, week] = await ask();
  expect(await answer.json()).toMatchObject({ decision: { action: "send_email", model: "current" } });
  expect(await week.json()).toMatchObject({ context: "current" });
  expect(classify).toHaveBeenCalledTimes(2);
  expect(calendar).toHaveBeenCalledTimes(2);
});

test.each(schedules("names", "texts", "current"))("aborted writer output cannot replace a fresh fill after $name", async ({ order }) => {
  const entities = gate<typeof names>();
  const texts = gate<typeof subject>();
  const write = { entities: vi.fn<Writer["entities"]>(writer.entities).mockImplementationOnce(entities.wait), texts: vi.fn<Writer["texts"]>(writer.texts).mockImplementationOnce(texts.wait) };
  const handle = createHandler(config, bindings({ write, lookup }));
  const controller = new AbortController();
  const previous = lines(await handle(fill(text, "send_email", { signal: controller.signal })));
  await Promise.all([entities.started, texts.started]);
  controller.abort();
  for (const step of order) {
    if (step === "current") await lines(await handle(draft()));
    if (step === "names") entities.resolve({ to: ["Obsolete"] });
    if (step === "texts") texts.resolve({ subject: "Stale", body: "Old" });
    await nextTurn();
  }
  expect((await previous).map((line) => line.step)).toEqual(["parse"]);
  const replay = await lines(await handle(draft()));
  expect(replay).toContainEqual(expect.objectContaining({ step: "entities", queries: names }));
  expect(replay).toContainEqual(expect.objectContaining({ step: "texts", fields: subject }));
  expect(write.entities).toHaveBeenCalledTimes(2);
  expect(write.texts).toHaveBeenCalledTimes(2);
});

test("a canceled lookup cannot replace the new recipient with an old contact", async () => {
  const delayed = gate<Candidate[]>();
  const contact = vi.fn(lookup.contact).mockImplementationOnce(delayed.wait);
  const handle = createHandler(config, bindings({ write: writer, lookup: { ...lookup, contact } }));
  const controller = new AbortController();
  const previous = lines(await handle(fill(text, "send_email", { signal: controller.signal })));
  await delayed.started;
  controller.abort();
  await lines(await handle(draft()));
  delayed.resolve([old]);
  await previous;
  await nextTurn();
  expect(await lines(await handle(draft()))).toContainEqual(expect.objectContaining({ step: "lookup", value: current }));
  expect(contact).toHaveBeenCalledTimes(2);
});

test.each(["reader", "request"])("canceling the %s releases the stream even when a writer ignores its signal", async (source) => {
  const stalled = gate<Record<string, string>>();
  const write = { entities: async () => ({}), texts: vi.fn<Writer["texts"]>(writer.texts).mockImplementationOnce(stalled.wait) };
  const handle = createHandler(config, bindings({ write }));
  const controller = new AbortController();
  const response = await handle(fill(text, "send_email", { signal: controller.signal }));
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Expected a streaming response");
  await stalled.started;
  await reader.read();
  await reader.read();
  const pending = reader.read();
  await nextTurn();
  if (source === "request") controller.abort();
  const canceled = source === "reader" ? reader.cancel() : Promise.resolve();
  const result = await Promise.race([Promise.all([pending, canceled]).then(([read]) => read.done), nextTurn(false)]);
  vi.spyOn(console, "error").mockImplementation(() => {});
  stalled.reject(new WriterAuthError());
  await Promise.all([pending, canceled]);
  await nextTurn();
  expect(result).toBe(true);
  expect(write.texts.mock.calls[0]?.[1].signal.aborted).toBe(true);
  expect(await lines(await handle(draft()))).toContainEqual(expect.objectContaining({ step: "texts", fields: subject }));
  expect(console.error).not.toHaveBeenCalled();
});

test.each(schedules("older", "newer"))("a concurrent miss reuses the newest successful answer after $name", async ({ order }) => {
  const older = gate<ClassifyAnswer>();
  const newer = gate<ClassifyAnswer>();
  const classify = vi.fn(older.wait).mockImplementationOnce(older.wait).mockImplementationOnce(newer.wait);
  const handle = createHandler(config, bindings({ classify: classifier(classify) }));
  const ask = () => handle(post({ op: "decide", text, timeZone: "America/New_York" }));
  const first = ask();
  await older.started;
  const second = ask();
  await newer.started;
  for (const event of order) {
    if (event === "older") {
      older.resolve({ probabilities: { post_message: 1 }, model: "old" });
      expect(await (await first).json()).toMatchObject({ decision: { model: "old" } });
    } else {
      newer.resolve({ probabilities: { send_email: 1 }, model: "new" });
      expect(await (await second).json()).toMatchObject({ decision: { model: "new" } });
    }
  }
  expect(await (await ask()).json()).toMatchObject({ decision: { action: "send_email", model: "new" } });
  expect(classify).toHaveBeenCalledTimes(2);
});
