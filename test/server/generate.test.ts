import { afterEach, expect, test, vi } from "vitest";
import { readNdjson, VIEW_LIMITS, type View, type ViewLine } from "../../src/core";
import { createHandler, type GenerateChunk, type Generator } from "../../src/server";
import { config } from "../fixtures/config";
import { samples, sampleView } from "../fixtures/view";
import { bindings, post } from "./request";

afterEach(() => { vi.restoreAllMocks(); });

const TEXT = "create a visualization for infectious diseases";
const ask = (extra: object = {}) => post({ op: "generate", text: TEXT, timeZone: "UTC", ...extra });
const gives = (...chunks: GenerateChunk[]): Generator => async function* () { yield* chunks; };

async function answer(generate: Generator, request = ask()): Promise<ViewLine[]> {
  const response = await createHandler(config, bindings({ generate }))(request);
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe("application/x-ndjson");
  const lines: ViewLine[] = [];
  if (response.body) for await (const line of readNdjson<ViewLine>(response.body)) lines.push(line);
  return lines;
}

test("a view arrives as its title, then each part, then done", async () => {
  expect(await answer(gives({ title: " Infectious diseases " }, { part: samples.bars }, { part: samples.table }))).toEqual([
    { title: "Infectious diseases" },
    { part: samples.bars },
    { part: samples.table },
    { end: "done" },
  ]);
});

test("a bad part is dropped and the rest are kept", async () => {
  expect(await answer(gives({ title: "T" }, { part: { ...samples.bars, unit: "" } }, { part: samples.table }))).toEqual([{ title: "T" }, { part: samples.table }, { end: "done" }]);
});

test("the headline comes after the parts, trimmed", async () => {
  expect(await answer(gives({ title: "T" }, { part: samples.text }, { lead: " Measles leads. " }))).toEqual([{ title: "T" }, { part: samples.text }, { lead: "Measles leads." }, { end: "done" }]);
});

test("a headline that is too long, or that has nothing under it, is left out", async () => {
  const long = "a".repeat(VIEW_LIMITS.lead + 1);
  expect(await answer(gives({ title: "T" }, { part: samples.text }, { lead: long }))).toEqual([{ title: "T" }, { part: samples.text }, { end: "done" }]);
  expect(await answer(gives({ title: "" }, { lead: "You are welcome." }))).toEqual([{ end: "none" }]);
});

test("a headline its own chart contradicts is left out, so the title stands", async () => {
  const wobbly = { ...samples.line, series: [{ label: "Prices", values: [400, 415, 410] }] };
  expect(await answer(gives({ title: "T" }, { part: wobbly }, { part: samples.text }, { lead: "Prices rose steadily." }))).toEqual([{ title: "T" }, { part: wobbly }, { part: samples.text }, { end: "done" }]);
  expect(await answer(gives({ title: "T" }, { part: samples.line }, { lead: "Cases fell steadily." }))).toEqual([{ title: "T" }, { part: samples.line }, { lead: "Cases fell steadily." }, { end: "done" }]);
});

test("a view of six parts keeps its headline", async () => {
  const six = Array.from({ length: VIEW_LIMITS.parts }, () => ({ part: samples.text }));
  expect((await answer(gives({ title: "T" }, ...six, { lead: "Said." }))).slice(-2)).toEqual([{ lead: "Said." }, { end: "done" }]);
});

test("the view ends at six parts, and the model is not read further", async () => {
  let read = 0;
  const lines = await answer(async function* () {
    yield { title: "T" };
    for (;;) {
      read += 1;
      yield { part: samples.text };
    }
  });
  expect(lines).toHaveLength(VIEW_LIMITS.parts + 2);
  expect(lines.at(-1)).toEqual({ end: "done" });
  expect(read).toBe(VIEW_LIMITS.parts + 1);
});

test("no parts means the message wants no view", async () => {
  expect(await answer(gives({ title: "" }))).toEqual([{ end: "none" }]);
  expect(await answer(gives())).toEqual([{ end: "none" }]);
});

test("parts that all fail the check are a failure, not a view nobody asked for", async () => {
  expect(await answer(gives({ title: "T" }, { part: { kind: "map" } }))).toEqual([{ title: "T" }, { end: "cut" }]);
});

test("a view with no title is named after the request", async () => {
  expect(await answer(gives({ title: " " }, { part: samples.text }))).toEqual([{ title: TEXT }, { part: samples.text }, { end: "done" }]);
});

test("a failure partway keeps what was drawn, says it was cut, and logs no text", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const lines = await answer(async function* () {
    yield { title: "T" };
    yield { part: samples.text };
    await Promise.resolve();
    throw new Error("overloaded");
  });
  expect(lines).toEqual([{ title: "T" }, { part: samples.text }, { end: "cut" }]);
  expect(log.mock.calls.flat().join(" ")).not.toContain("infectious");
});

test("an app without the binding says it cannot build views, and spends nothing", async () => {
  const response = await createHandler(config, bindings())(ask());
  expect(response.status).toBe(501);
  expect(await response.json()).toEqual({ error: "unsupported" });
});

test("a response the binding throws before its first line is the answer", async () => {
  const refuse: Generator = () => { throw Response.json({ error: "cap" }, { status: 429 }); };
  const later: Generator = async function* () {
    await Promise.resolve();
    throw Response.json({ error: "cap" }, { status: 429 });
    yield { title: "never" };
  };
  for (const generate of [refuse, later]) {
    const response = await createHandler(config, bindings({ generate }))(ask());
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "cap" });
  }
});

test("the binding gets the text and the last view, checked", async () => {
  const seen: { text: string; previous: View | null }[] = [];
  const generate: Generator = async function* (input) {
    seen.push(input);
    yield { title: "" };
  };
  await answer(generate);
  await answer(generate, ask({ previous: { ...sampleView, extra: "dropped" } }));
  expect(seen).toEqual([{ text: TEXT, previous: null }, { text: TEXT, previous: sampleView }]);
  const bad = await createHandler(config, bindings({ generate }))(ask({ previous: { title: "T", parts: [{ kind: "map" }] } }));
  expect(bad.status).toBe(400);
});

test("someone who leaves stops the model, even while it is thinking", async () => {
  let drawn = 0;
  let aborted = false;
  const generate: Generator = async function* (_input, { signal }) {
    yield { title: "T" };
    drawn += 1;
    yield { part: samples.text };
    await new Promise<void>((resolve) => { signal.addEventListener("abort", () => { aborted = true; resolve(); }); });
    drawn += 1;
    yield { part: samples.text };
  };
  const response = await createHandler(config, bindings({ generate }))(ask());
  const reader = response.body?.getReader();
  await reader?.read();
  await reader?.read();
  await vi.waitFor(() => { expect(drawn).toBe(1); });
  await new Promise((resolve) => setTimeout(resolve, 0));
  await reader?.cancel();
  expect(aborted).toBe(true);
  expect(drawn).toBeLessThan(3);
});
