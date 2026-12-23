import { act, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { expect, test, vi } from "vitest";
import type { ViewLine } from "../../src/core";
import { TransportError, useGenerated, type ViewTransport } from "../../src/react";
import { samples, sampleView } from "../fixtures/view";
import { flush, lineStream } from "./fakes";

const TEXT = "create a visualization for infectious diseases";

function render() {
  const streams: ReturnType<typeof lineStream<ViewLine>>[] = [];
  const signals: AbortSignal[] = [];
  const generate = vi.fn<ViewTransport["generate"]>((_request, { signal }) => {
    const stream = lineStream<ViewLine>();
    streams.push(stream);
    signals.push(signal);
    return stream.iterate(signal);
  });
  const onError = vi.fn();
  const hook = renderHook(() => useGenerated({ transport: { generate }, timeZone: "UTC", onError }), { wrapper: StrictMode });
  const start = (text: string, previous?: typeof sampleView) => {
    let id = "";
    act(() => { id = hook.result.current.generate(text, previous); });
    return id;
  };
  const stream = (index: number) => {
    const found = streams[index];
    if (!found) throw new Error(`No view number ${String(index)} was asked for.`);
    return found;
  };
  return { ...hook, generate, onError, signals, start, stream, views: () => hook.result.current.views };
}

test("the request shows at once, then the title and each part in the order they arrive", async () => {
  const h = render();
  const id = h.start(TEXT, sampleView);
  expect(h.views()).toEqual([{ id, text: TEXT, title: "", lead: "", parts: [], status: "building", error: null }]);
  expect(h.generate.mock.calls[0]?.[0]).toEqual({ text: TEXT, previous: sampleView });
  await flush(() => { h.stream(0).push({ title: "Infectious diseases" }, { part: samples.bars }); });
  expect(h.views()[0]).toMatchObject({ title: "Infectious diseases", parts: [samples.bars], status: "building" });
  await flush(() => { h.stream(0).push({ part: samples.table }, { lead: "Measles leads." }, { end: "done" }); h.stream(0).close(); });
  expect(h.views()[0]).toMatchObject({ lead: "Measles leads.", parts: [samples.bars, samples.table], status: "done", error: null });
});

test("a message that wants no view keeps its text", async () => {
  const h = render();
  h.start("thanks");
  await flush(() => { h.stream(0).push({ end: "none" }); h.stream(0).close(); });
  expect(h.views()).toMatchObject([{ text: "thanks", parts: [], status: "none" }]);
});

test("two requests build side by side, each under its own text", async () => {
  const h = render();
  h.start("first");
  h.start("second");
  await flush(() => { h.stream(1).push({ title: "Two" }, { part: samples.text }, { end: "done" }); h.stream(1).close(); });
  await flush(() => { h.stream(0).push({ title: "One" }, { part: samples.table }, { end: "done" }); h.stream(0).close(); });
  expect(h.views()).toMatchObject([
    { text: "first", title: "One", parts: [samples.table], status: "done" },
    { text: "second", title: "Two", parts: [samples.text], status: "done" },
  ]);
});

test("a failure keeps the finished parts and says why", async () => {
  const h = render();
  h.start(TEXT);
  const error = new TransportError(429, "cap");
  await flush(() => { h.stream(0).push({ title: "T" }, { part: samples.bars }); });
  await flush(() => { h.stream(0).fail(error); });
  expect(h.views()[0]).toMatchObject({ parts: [samples.bars], status: "cut", error: "cap" });
  expect(h.onError).toHaveBeenCalledExactlyOnceWith("generate", error);
});

test("a stream that closes without an end line was cut", async () => {
  const h = render();
  h.start(TEXT);
  await flush(() => { h.stream(0).push({ title: "T" }); h.stream(0).close(); });
  expect(h.views()[0]).toMatchObject({ status: "cut", error: null });
});

test("trying again rebuilds the same view from the same request", async () => {
  const h = render();
  const id = h.start(TEXT, sampleView);
  await flush(() => { h.stream(0).push({ title: "T" }, { part: samples.bars }, { lead: "Said." }, { end: "cut" }); h.stream(0).close(); });
  act(() => { h.result.current.retry(id); h.result.current.retry(id); });
  expect(h.generate).toHaveBeenCalledTimes(2);
  expect(h.generate.mock.calls[1]?.[0]).toEqual({ text: TEXT, previous: sampleView });
  expect(h.views()).toEqual([{ id, text: TEXT, title: "", lead: "", parts: [], status: "building", error: null }]);
  await flush(() => { h.stream(1).push({ title: "T2" }, { part: samples.table }, { end: "done" }); h.stream(1).close(); });
  expect(h.views()).toMatchObject([{ id, title: "T2", parts: [samples.table], status: "done" }]);
});

test("leaving the page stops every view still building", () => {
  const h = render();
  h.start("first");
  h.start("second");
  h.unmount();
  expect(h.signals.map((signal) => signal.aborted)).toEqual([true, true]);
  expect(h.onError).not.toHaveBeenCalled();
});
