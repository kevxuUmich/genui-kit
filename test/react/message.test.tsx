import { act } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { RunAnswer } from "../../src/core";
import { TransportError } from "../../src/react";
import { TEXT, advance, end, fail, fakeTransport, filled, flush, key, renderComposer, settle, sure } from "./fakes";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

async function openComplete(f: ReturnType<typeof fakeTransport>, result: { current: ReturnType<typeof renderComposer>["result"]["current"] }) {
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await settle(f.decide(0), sure("send_email"));
  act(() => { result.current.onKeyDown(key("Enter")); });
  await flush(() => { f.fill(0).push(...filled, end); });
}

test("a retry runs the text the card was confirmed with, and success keeps what was typed during the run", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  await openComplete(f, result);
  act(() => { result.current.confirm(); });
  act(() => { result.current.setText("also tell sam the numbers are in"); });
  await settle(f.run(0), { ok: false, error: "no" });
  expect(result.current.card?.stage).toBe("failed");
  act(() => { result.current.confirm(); });
  expect(f.transport.run.mock.calls.map(([request]) => request.text)).toEqual([TEXT, TEXT]);
  await settle(f.run(1), { ok: true, result: null });
  expect(result.current.text).toBe("also tell sam the numbers are in");
});

test("a click and a submit in one event turn start only one run and cannot forward the same card", async () => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport);
  await openComplete(f, result);
  act(() => {
    result.current.confirm();
    result.current.onKeyDown(key("Enter"));
    result.current.sendToAgent();
  });
  expect(f.transport.run).toHaveBeenCalledOnce();
  expect(onSend).not.toHaveBeenCalled();
  await settle(f.run(0), { ok: true, result: "sent" });
  expect(result.current.card?.result).toBe("sent");
});

test("sending to the agent consumes a confirmation even before React renders the next message", async () => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport);
  await openComplete(f, result);
  act(() => {
    result.current.sendToAgent();
    result.current.confirm();
    result.current.onKeyDown(key("Enter", { metaKey: true }));
  });
  expect(onSend).toHaveBeenCalledOnce();
  expect(f.transport.run).not.toHaveBeenCalled();
  expect(result.current.card).toBeNull();
});

test("editing the recipient and submitting in the same event cannot send the old fields", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  await openComplete(f, result);
  act(() => {
    result.current.card?.props.set({ to: [] });
    result.current.confirm();
  });
  expect(f.transport.run).not.toHaveBeenCalled();
  expect(result.current.card?.canConfirm).toBe(false);
  expect(result.current.card?.stage).toBe("open");
  act(() => { result.current.confirm(); });
  expect(f.transport.run).not.toHaveBeenCalled();
  expect(result.current.card?.stage).toBe("open");
});

test("leaving the composer invalidates every pending confirmation and forwarding callback", async () => {
  const f = fakeTransport();
  const { result, onSend, unmount } = renderComposer(f.transport);
  await openComplete(f, result);
  const previous = result.current;
  unmount();
  previous.confirm();
  previous.sendToAgent();
  previous.card?.props.set({ subject: "late edit" });
  expect(f.transport.run).not.toHaveBeenCalled();
  expect(onSend).not.toHaveBeenCalled();
});

test("picking the offered action on an open card opens it and starts its fill at once", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  await openComplete(f, result);
  act(() => { result.current.setText("tell the team the q3 deck is out"); });
  await advance(120);
  await settle(f.decide(1), sure("post_message"));
  expect(result.current.card).toMatchObject({ action: "send_email", offer: "post_message" });
  act(() => { result.current.force("post_message"); });
  expect(result.current.card).toMatchObject({ action: "post_message", stage: "open" });
  expect(f.transport.fill.mock.calls.map(([request]) => request.action)).toEqual(["send_email", "post_message"]);
});

test("clearing the composer starts a new message", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await settle(f.decide(0), sure("send_email"));
  act(() => { result.current.setText(""); });
  act(() => { result.current.setText("lunch with sam friday at noon"); });
  await advance(120);
  const [first, second] = f.transport.decide.mock.calls.map(([, options]) => options.messageId);
  expect(second).toBeDefined();
  expect(second).not.toBe(first);
});

test("a refused run did not run, and one whose answer was lost may have run and retries with the same key", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  await openComplete(f, result);
  const attempt = async (index: number, outcome: Error | RunAnswer) => {
    act(() => { result.current.confirm(); });
    await (outcome instanceof Error ? fail(f.run(index), outcome) : settle(f.run(index), outcome));
    const card = result.current.card;
    return card && { error: card.error, errorCode: card.errorCode };
  };
  const notRun = { error: "The action did not run.", errorCode: "did_not_run" };
  const mayHave = { error: "The action may have run. Check before you try again.", errorCode: "may_have_run" };
  expect(await attempt(0, new TransportError(403, "forbidden"))).toEqual(notRun);
  expect(await attempt(1, { ok: false, error: "The action did not run." })).toEqual(notRun);
  expect(await attempt(2, new TypeError("Failed to fetch"))).toEqual(mayHave);
  expect(await attempt(3, new TransportError(504, "server"))).toEqual(mayHave);
  expect(await attempt(4, new TransportError(408, "server"))).toEqual(mayHave);
  expect(await attempt(5, new TransportError(200, "bad_response"))).toEqual(mayHave);
  expect(await attempt(6, new TransportError(429, "limit"))).toEqual(mayHave);
  expect(new Set(f.transport.run.mock.calls.map(([request]) => request.key)).size).toBe(1);
});

test("an uncertain action checks its receipt before another confirmation can write or send to the agent", async () => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport);
  await openComplete(f, result);
  act(() => { result.current.confirm(); });
  await fail(f.run(0), new TypeError("lost"));
  act(() => { result.current.sendToAgent(); });
  act(() => { result.current.onKeyDown(key("Enter", { metaKey: true })); });
  expect(onSend).not.toHaveBeenCalled();
  act(() => { result.current.confirm(); });
  const first = f.transport.run.mock.calls[0]?.[0];
  expect(f.transport.run.mock.calls[1]?.[0]).toEqual({ ...first, checkOnly: true });
  await settle(f.run(1), { ok: false, error: "No delivery", mayHaveRun: false });
  expect(result.current.card).toMatchObject({ errorCode: "did_not_run", props: { mode: "compose" } });
  expect(f.transport.run).toHaveBeenCalledTimes(2);
  act(() => { result.current.confirm(); });
  expect(f.transport.run.mock.calls[2]?.[0]).toEqual(first);
  await settle(f.run(2), { ok: true, result: "sent" });
  expect(result.current.card?.stage).toBe("done");
});
