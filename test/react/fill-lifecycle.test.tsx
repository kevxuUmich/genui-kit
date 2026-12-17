import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ComposerEvent, ComposerState, Stage } from "../../src/core";
import { useComposer } from "../../src/react";
import { useFill } from "../../src/react/use-fill";
import { cardOf, committedTo, openCard, opened, run } from "../core/composer-helpers";
import { config } from "../fixtures/config";
import { TEXT, advance, end, fakeTransport, filled, flush, lineStream, renderComposer, settle, sure } from "./fakes";

const action = "send_email";
const who = { org: "company", user: "dana" };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

function mount(state: ComposerState) {
  const f = fakeTransport();
  const dispatch = vi.fn<(event: ComposerEvent) => void>();
  const lastKey = { current: Date.now() };
  const options = { config, transport: f.transport, dispatch, messageId: "m", timeZone: "UTC", lastKey };
  const hook = renderHook(({ state, enabled }) => { useFill({ ...options, state, enabled }); }, { initialProps: { state, enabled: true } });
  return { ...hook, ...f, dispatch };
}

test("a queued prefill is cancelled on dismissal or unmount and an explicit open fills immediately", async () => {
  const shown = committedTo(action);
  const dismissed = mount(shown);
  const leaving = mount(shown);
  await advance(300);
  dismissed.rerender({ state: run(shown, { type: "dismissed" }), enabled: true });
  leaving.unmount();
  const open = mount(run(shown, opened("key")));
  await advance(0);
  expect(open.dispatch).toHaveBeenCalledExactlyOnceWith({ type: "fillStarted", action, text: TEXT });
  await advance(500);
  expect(dismissed.dispatch).not.toHaveBeenCalled();
  expect(leaving.dispatch).not.toHaveBeenCalled();
});

test("disabled, executing or recorded cards cannot start a stream even with an unfinished fill", async () => {
  const filling = openCard(action);
  const withStage = (stage: Stage) => ({ ...filling, card: { ...cardOf(filling), stage } });
  const hook = mount(withStage("running"));
  hook.rerender({ state: withStage("done"), enabled: true });
  hook.rerender({ state: filling, enabled: false });
  hook.rerender({ state: { ...filling, dismissed: true }, enabled: true });
  await advance(500);
  expect(hook.transport.fill).not.toHaveBeenCalled();
  expect(hook.dispatch).not.toHaveBeenCalled();
  hook.rerender({ state: filling, enabled: true });
  expect(hook.transport.fill).toHaveBeenCalledOnce();
  hook.rerender({ state: filling, enabled: false });
  expect(hook.transport.fill.mock.calls[0]?.[1].signal.aborted).toBe(true);
});

test.each(["close", "fail"])("returning to the same prompt ignores old lines and a late %s", async (finish) => {
  const f = fakeTransport();
  const old = lineStream();
  const ignored = new AbortController().signal;
  f.transport.fill.mockImplementationOnce(() => old.iterate(ignored));
  const onError = vi.fn();
  const { result } = renderComposer(f.transport, { onError });
  const type = (text: string) => { act(() => { result.current.setText(text); }); };
  type(TEXT);
  await advance(120);
  await settle(f.decide(0), sure(action));
  act(() => { result.current.review(); });
  type("email someone else");
  type(TEXT);
  await advance(400);
  expect(f.transport.fill.mock.calls.map(([, { signal }]) => signal.aborted)).toEqual([true, false]);
  if (finish === "close") await flush(() => { old.push(...filled); old.close(); });
  else await flush(() => { old.fail(new Error("obsolete")); });
  expect(onError).not.toHaveBeenCalled();
  expect(result.current.card?.filling).toBe(true);
  expect(result.current.card?.props.fields).toEqual({});
  await flush(() => { f.fill(0).push(...filled, end); });
  expect(result.current.card?.canConfirm).toBe(true);
});

function signedIn() {
  const f = fakeTransport();
  const { result, rerender } = renderHook((owner: typeof who) => useComposer({ config, who: owner, transport: f.transport, onSend: vi.fn() }), { initialProps: who });
  const review = async (index: number) => {
    act(() => { result.current.setText("send an email to dana"); });
    act(() => { result.current.review(); });
    await flush(() => { f.fill(index).push(...filled, end); });
    expect(result.current.card?.canConfirm).toBe(true);
  };
  return { ...f, result, rerender, review };
}

test("replacing the signed-in person clears a pending review and aborts its stream", async () => {
  const f = signedIn();
  const { result, rerender } = f;
  act(() => { result.current.setText("send an email to dana"); });
  act(() => { result.current.review(); });
  await flush(() => { f.fill(0).push(...filled); });
  expect(result.current.card?.canConfirm).toBe(true);
  rerender({ ...who, user: "sam" });
  act(() => { result.current.confirm(); });
  expect(f.transport.run).not.toHaveBeenCalled();
  expect(f.transport.fill.mock.calls[0]?.[1].signal.aborted).toBe(true);
  expect(result.current.text).toBe("");
  expect(result.current.card).toBeNull();
  expect(result.current.line).toBeNull();
});

test("a retained handler and a late receipt from a previous organization cannot affect the next review", async () => {
  const f = signedIn();
  const { result, rerender, review } = f;
  await review(0);
  const previous = result.current;
  rerender({ ...who });
  expect(result.current.card?.canConfirm).toBe(true);
  act(() => { result.current.confirm(); });
  rerender({ ...who, org: "another" });
  expect(result.current.card).toBeNull();
  rerender(who);
  await review(1);
  act(() => {
    previous.card?.props.set({ subject: "stale" });
    previous.setText("a private draft from the previous organization");
    previous.confirm();
  });
  await advance(120);
  expect(f.transport.decide.mock.calls.map(([text]) => text)).toEqual(["send an email to dana"]);
  expect(f.transport.run).toHaveBeenCalledOnce();
  expect(result.current.card?.props.fields["subject"]).toBe("Q3 deck");
  act(() => { result.current.confirm(); });
  const messages = f.transport.run.mock.calls.map(([, options]) => options.messageId);
  expect(new Set(messages).size).toBe(2);
  await settle(f.run(0), { ok: true, result: "old" });
  expect(result.current.card?.stage).toBe("running");
  await settle(f.run(1), { ok: true, result: "current" });
  expect(result.current.card?.result).toBe("current");
});

test("a late success cannot rotate the next person's message id between fill and confirmation", async () => {
  const { result, rerender, review, transport, run } = signedIn();
  await review(0);
  act(() => { result.current.confirm(); });
  rerender({ ...who, user: "sam" });
  await review(1);
  await settle(run(0), { ok: true, result: "previous" });
  act(() => { result.current.confirm(); });
  const ids = transport.fill.mock.calls.map(([, options]) => options.messageId);
  expect(new Set(ids).size).toBe(2);
  expect(transport.run.mock.calls.map(([, options]) => options.messageId)).toEqual(ids);
});
