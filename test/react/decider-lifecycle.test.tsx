import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Correction, CorrectionStore } from "../../src/core";
import { useComposer } from "../../src/react";
import { useDecide } from "../../src/react/use-decide";
import { config } from "../fixtures/config";
import { deferred } from "../schedule";
import { TEXT, advance, fail, fakeStore, fakeTransport, flush, nextFrame, renderComposer, settle, sure } from "./fakes";

const who = { org: "o1", user: "u1" };
const correction = { text: TEXT, action: "post_message", savedAt: 1 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

function decider() {
  const f = fakeTransport();
  const dispatch = vi.fn();
  const store = fakeStore();
  const hook = renderHook(() => useDecide({ config, transport: f.transport, who, store, dispatch, messageId: "1", timeZone: "UTC" }));
  return { ...f, ...hook, dispatch, store };
}

test("a blank edit cancels the queued decision, including cached work due on the next frame", async () => {
  const { result, transport, decide, dispatch } = decider();
  result.current.type(TEXT);
  result.current.type("   ");
  await advance(200);
  expect(transport.decide).not.toHaveBeenCalled();
  result.current.type(TEXT);
  await advance(120);
  await settle(decide(0), sure("send_email"));
  result.current.type(TEXT);
  result.current.type("");
  await nextFrame();
  expect(dispatch).toHaveBeenCalledOnce();
  expect(transport.decide).toHaveBeenCalledOnce();
});

test("leaving cancels a queued request or aborts a pending response", async () => {
  const queued = decider();
  queued.result.current.type(TEXT);
  queued.unmount();
  await advance(120);
  expect(queued.transport.decide).not.toHaveBeenCalled();
  const pending = decider();
  pending.result.current.type(TEXT);
  await advance(120);
  pending.unmount();
  expect(pending.transport.decide.mock.calls[0]?.[1].signal.aborted).toBe(true);
  await settle(pending.decide(0), sure("send_email"));
  expect(pending.dispatch).not.toHaveBeenCalled();
});

test("an offline answer can be replaced by a model and only the model goes into the cache", async () => {
  const { result, transport, decide, dispatch } = decider();
  result.current.type(TEXT);
  await advance(120);
  await settle(decide(0), { ...sure("post_message"), source: "offline" as const });
  result.current.type(TEXT);
  await advance(120);
  expect(transport.decide).toHaveBeenCalledTimes(2);
  const answer = sure("send_email");
  await settle(decide(1), answer);
  expect(dispatch).toHaveBeenCalledTimes(2);
  await expect(result.current.now(TEXT)).resolves.toEqual(answer);
  await expect(result.current.now("send an email to sam")).resolves.toMatchObject({ source: "pin" });
  expect(transport.decide).toHaveBeenCalledTimes(2);
});

test("the result of a cancelled read cannot replace the new correction store", async () => {
  const delayed = deferred<Correction[]>();
  const previous = fakeStore();
  previous.list.mockReturnValueOnce(delayed.promise);
  const current = fakeStore([correction]);
  const { transport } = fakeTransport();
  const { result, rerender } = renderHook((corrections: CorrectionStore) => useComposer({ config, who, transport, corrections, onSend: vi.fn() }),
    { initialProps: previous });
  rerender(current);
  await flush();
  await settle(delayed, [{ ...correction, action: "create_event" }]);
  act(() => { result.current.setText(TEXT); });
  expect(result.current.card?.action).toBe(correction.action);
});

test("while a new store loads, typing cannot consult the previous person's corrections", async () => {
  const { transport } = fakeTransport();
  const next = fakeStore();
  const pending = deferred<Correction[]>();
  next.list.mockReturnValueOnce(pending.promise);
  const { result, rerender } = renderHook(({ corrections, user }) => useComposer({ config, who: { ...who, user }, transport, corrections, onSend: vi.fn() }),
    { initialProps: { corrections: fakeStore([correction]), user: who.user } });
  await flush();
  rerender({ corrections: next, user: "another" });
  act(() => { result.current.setText(TEXT); });
  expect(result.current.card).toBeNull();
  await settle(pending, []);
  await advance(120);
  expect(transport.decide).toHaveBeenCalledOnce();
});

test("an older list arriving after a save cannot erase a newly reloaded correction", async () => {
  const store = fakeStore([correction]);
  const previous = deferred<Correction[]>();
  store.list.mockReturnValueOnce(previous.promise);
  const f = fakeTransport();
  const { result } = renderComposer(f.transport, { corrections: store });
  act(() => { result.current.setText(TEXT); });
  act(() => { result.current.force(correction.action); });
  await flush(() => { result.current.sendToAgent(); });
  expect(store.list).toHaveBeenCalledTimes(2);
  await settle(previous, []);
  act(() => { result.current.setText(TEXT); });
  expect(result.current.line?.source).toBe("user");
  expect(result.current.card?.action).toBe(correction.action);
  await advance(120);
  expect(f.transport.decide).not.toHaveBeenCalled();
});

test("read failures report the right operation, and only to an active listener", async () => {
  const stored = deferred<Correction[]>();
  const store = fakeStore();
  const unavailable = new Error("storage unavailable");
  store.list.mockRejectedValueOnce(unavailable).mockReturnValueOnce(stored.promise);
  const onError = vi.fn();
  const f = fakeTransport();
  renderComposer(f.transport, { corrections: store, onError });
  await flush();
  expect(onError.mock.calls).toEqual([["corrections", unavailable]]);
  const { unmount } = renderComposer(f.transport, { corrections: store, onError });
  unmount();
  await fail(stored, unavailable);
  expect(onError).toHaveBeenCalledOnce();
});

test("a missing error handler never turns a failed decision into a rejection", async () => {
  const { result, decide } = decider();
  const answer = result.current.now(TEXT);
  await fail(decide(0), new Error("offline"));
  await expect(answer).resolves.toBeNull();
});

test("switching users aborts the previous pending decision even when the prompt has not changed", async () => {
  const f = fakeTransport();
  const { result, rerender } = renderHook((user: string) => useComposer({ config, who: { ...who, user }, transport: f.transport, onSend: vi.fn() }),
    { initialProps: who.user });
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  rerender("another");
  expect(f.transport.decide.mock.calls[0]?.[1].signal.aborted).toBe(true);
  await settle(f.decide(0), sure("send_email"));
  expect(result.current.card).toBeNull();
});
