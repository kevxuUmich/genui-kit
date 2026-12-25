import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useComposer } from "../../src/react";
import { HOLD, dana, described, fail, fakeAllowances, fakeTransport, renderComposer, settle, TEXT } from "./fakes";

afterEach(() => { localStorage.clear(); });

type Composer = { current: ReturnType<typeof useComposer> };
const fields = { title: "Focus time", start: "2026-12-25T14:00", end: "2026-12-25T15:00" };

async function ran(f: ReturnType<typeof fakeTransport>, result: Composer, action = "create_event", patch: Parameters<NonNullable<Composer["current"]["card"]>["props"]["set"]>[0] = fields) {
  act(() => { result.current.setText(action === "create_event" ? HOLD : TEXT); });
  act(() => { result.current.force(action); });
  act(() => { result.current.review(); });
  act(() => { result.current.card?.props.set(patch); });
  act(() => { result.current.confirm(); });
  await settle(f.run(0), { ok: true, result: null });
}

function setup(onError = vi.fn()) {
  const f = fakeTransport();
  const limits = fakeAllowances();
  const transport = { ...f.transport, undo: limits.transport.undo };
  return { f, limits, onError, transport, ...renderComposer(transport, { config: described, onError }) };
}

test("undo sends the card's own key once, however often it is pressed", async () => {
  const { f, limits, result } = setup();
  await ran(f, result);
  expect(result.current.card?.undo).toBe("ready");
  act(() => {
    result.current.undo();
    result.current.undo();
  });
  act(() => { result.current.undo(); });
  expect(result.current.card).toMatchObject({ stage: "done", undo: "undoing" });
  expect(limits.transport.undo.mock.calls.map(([request]) => request)).toEqual([{ action: "create_event", key: f.transport.run.mock.calls[0]?.[0].key }]);
  await settle(limits.undo(0), { ok: true });
  expect(result.current.card?.undo).toBe("undone");
  act(() => { result.current.undo(); });
  expect(limits.transport.undo).toHaveBeenCalledOnce();
});

test("a failed undo tells the app why and can be tried again with the same key", async () => {
  const { f, limits, result, onError } = setup();
  await ran(f, result);
  act(() => { result.current.undo(); });
  await settle(limits.undo(0), { ok: false, error: "The calendar is offline." });
  expect(result.current.card?.undo).toBe("failed");
  act(() => { result.current.undo(); });
  const lost = new TypeError("Load failed");
  await fail(limits.undo(1), lost);
  expect(result.current.card?.undo).toBe("failed");
  expect(onError.mock.calls).toEqual([["undo", new Error("The calendar is offline.")], ["undo", lost]]);
  act(() => { result.current.undo(); });
  await settle(limits.undo(2), { ok: true });
  expect(result.current.card?.undo).toBe("undone");
  expect(new Set(limits.transport.undo.mock.calls.map(([{ key }]) => key)).size).toBe(1);
});

test("an undo that lands after the next message has started leaves that message alone", async () => {
  const { f, limits, result } = setup();
  await ran(f, result);
  act(() => { result.current.undo(); });
  act(() => { result.current.setText("send an email to dana"); });
  await settle(limits.undo(0), { ok: true });
  expect(result.current).toMatchObject({ text: "send an email to dana", card: { action: "send_email", stage: "shown", undo: "none" } });
});

test("an undo that lands after the user changed reaches nobody", async () => {
  const f = fakeTransport();
  const limits = fakeAllowances();
  const onError = vi.fn();
  const transport = { ...f.transport, undo: limits.transport.undo };
  const { result, rerender } = renderHook(({ user }) => useComposer({ config: described, transport, who: { org: "o1", user }, onSend: vi.fn(), onError }), { initialProps: { user: "u1" } });
  await ran(f, result);
  act(() => { result.current.undo(); });
  rerender({ user: "u2" });
  await fail(limits.undo(0), new TypeError("Load failed"));
  expect(result.current.card).toBeNull();
  expect(onError).not.toHaveBeenCalled();
});

test("an action with no undo offers none", async () => {
  const { f, limits, result } = setup();
  await ran(f, result, "send_email", { to: [dana], subject: "Q3", body: "Hi" });
  act(() => { result.current.undo(); });
  expect(result.current.card).toMatchObject({ stage: "done", undo: "none" });
  expect(limits.transport.undo).not.toHaveBeenCalled();
});
