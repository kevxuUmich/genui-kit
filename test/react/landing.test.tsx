import { act } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Decision } from "../../src/core";
import type { Deferred } from "../schedule";
import { TEXT, advance, end, fakeTransport, filled, flush, key, renderComposer, settle, sure } from "./fakes";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

const beforeTheScreenUpdates = (pending: Deferred<Decision>, decision: Decision, press: () => void) => act(async () => {
  pending.resolve(decision);
  for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  press();
});

test.each(["none", "send_email"])("Enter sends the message when a decision for %s has just landed", async (action) => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport);
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await beforeTheScreenUpdates(f.decide(0), sure(action), () => { result.current.onKeyDown(key("Enter")); });
  expect(onSend.mock.calls).toEqual([[TEXT, null]]);
  expect(result.current).toMatchObject({ text: "", card: null });
});

test("in shadow mode Enter sends the message when a decision has just landed", async () => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport, { shadow: true });
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await settle(f.decide(0), sure("send_email"));
  act(() => { result.current.setText(`${TEXT} please`); });
  await advance(120);
  await beforeTheScreenUpdates(f.decide(1), sure("send_email"), () => { result.current.onKeyDown(key("Enter")); });
  expect(onSend.mock.calls).toEqual([[`${TEXT} please`, null]]);
});

test("a shown card goes to the agent when a decision that keeps it has just landed", async () => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport);
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await settle(f.decide(0), sure("send_email"));
  act(() => { result.current.setText(`${TEXT} please`); });
  await advance(120);
  await beforeTheScreenUpdates(f.decide(1), sure("send_email"), () => { result.current.sendToAgent(); });
  expect(onSend).toHaveBeenCalledOnce();
  expect(onSend.mock.calls[0]?.[1]).toMatchObject({ action: "send_email" });
});

test("an open card confirms when a decision that keeps it has just landed", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await settle(f.decide(0), sure("send_email"));
  act(() => { result.current.onKeyDown(key("Enter")); });
  await flush(() => { f.fill(0).push(...filled, end); });
  act(() => { result.current.setText(`${TEXT} please`); });
  await advance(400);
  await flush(() => { f.fill(1).push(...filled, end); });
  expect(result.current.card).toMatchObject({ stage: "open", canConfirm: true });
  await beforeTheScreenUpdates(f.decide(1), sure("send_email"), () => { result.current.confirm(); });
  expect(f.transport.run).toHaveBeenCalledOnce();
});

test("an edited card does not go to the agent until the edit is on screen", async () => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport);
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await settle(f.decide(0), sure("send_email"));
  act(() => { result.current.onKeyDown(key("Enter")); });
  await flush(() => { f.fill(0).push(...filled, end); });
  act(() => {
    result.current.card?.props.set({ subject: "Q4 deck" });
    result.current.sendToAgent();
  });
  expect(onSend).not.toHaveBeenCalled();
  act(() => { result.current.sendToAgent(); });
  expect(onSend.mock.calls[0]?.[1]).toMatchObject({ fields: { subject: "Q4 deck" } });
});
