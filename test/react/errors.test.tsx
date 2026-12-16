import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TransportError, usePreview } from "../../src/react";
import { advance, dana, fail, fakeTransport, renderComposer, withContext } from "./fakes";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

test("each failed request reaches onError with its op, and an aborted one never does", async () => {
  const f = fakeTransport();
  const onError = vi.fn<(op: string, error: unknown) => void>();
  const { result } = renderComposer(f.transport, { onError, config: withContext(() => ({ thread: "t-1" })) });
  act(() => { result.current.setText("send an email to dana"); });
  await advance(120);
  act(() => { result.current.setText("send an email to dana now"); });
  await fail(f.decide(0), new DOMException("The operation was aborted.", "AbortError"));
  await advance(120);
  const limit = new TransportError(429, "limit");
  await fail(f.decide(1), limit);
  const down = new TransportError(502, "server");
  await fail(f.context(0), down);
  act(() => { result.current.review(); });
  const cut = new TypeError("Failed to fetch");
  await act(async () => { f.fill(0).fail(cut); await Promise.resolve(); await Promise.resolve(); });
  act(() => { result.current.card?.props.set({ to: [dana], subject: "Q3", body: "Hi" }); });
  act(() => { result.current.confirm(); });
  const lost = new TypeError("Load failed");
  await fail(f.run(0), lost);
  expect(onError.mock.calls).toEqual([["decide", limit], ["context", down], ["fill", cut], ["run", lost]]);
});

test("a preview's failed context reaches onError", async () => {
  const f = fakeTransport();
  const onError = vi.fn<(op: string, error: unknown) => void>();
  renderHook(() => usePreview("mail_send", { subject: "Q3" }, { config: withContext(() => ({ thread: "t-1" })), transport: f.transport, onError }));
  const down = new TransportError(502, "server");
  await fail(f.context(0), down);
  expect(onError.mock.calls).toEqual([["context", down]]);
});
