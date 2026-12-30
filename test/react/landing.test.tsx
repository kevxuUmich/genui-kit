import { act } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Decision } from "../../src/core";
import type { Deferred } from "../schedule";
import { TEXT, advance, end, fakeTransport, filled, flush, key, nora, renderComposer, settle, sure } from "./fakes";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

const landing = (land: () => void, press: () => void) => act(async () => {
  land();
  for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  press();
});

const beforeTheScreenUpdates = (pending: Deferred<Decision>, decision: Decision, press: () => void) => landing(() => { pending.resolve(decision); }, press);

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

test.each([["a line", filled.slice(0, 1)], ["the last line", [...filled, end]]])("an open card goes to the agent as it looked when %s of its draft has just landed", async (_, lines) => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport);
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await settle(f.decide(0), sure("send_email"));
  act(() => { result.current.onKeyDown(key("Enter")); });
  await flush();
  await landing(() => { f.fill(0).push(...lines); }, () => { result.current.onKeyDown(key("Enter", { metaKey: true })); });
  expect(onSend.mock.calls).toEqual([[TEXT, { action: "send_email", fields: {}, chosenBy: "app" }]]);
  expect(result.current).toMatchObject({ text: "", card: null });
});

test("an open card does not confirm when its draft has just landed", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await settle(f.decide(0), sure("send_email"));
  act(() => { result.current.onKeyDown(key("Enter")); });
  await flush();
  await landing(() => { f.fill(0).push(...filled, end); }, () => { result.current.confirm(); });
  expect(f.transport.run).not.toHaveBeenCalled();
  act(() => { result.current.confirm(); });
  expect(f.transport.run).toHaveBeenCalledOnce();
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

test("a card does not go to the agent until the name just picked is on screen", async () => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport);
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await settle(f.decide(0), sure("send_email"));
  act(() => { result.current.onKeyDown(key("Enter")); });
  await flush(() => { f.fill(0).push({ step: "lookup", field: "to", query: "nora", candidates: [nora, { ...nora, id: "c-other" }], ms: 40 }); });
  act(() => {
    result.current.pick("to", nora);
    result.current.sendToAgent();
  });
  expect(onSend).not.toHaveBeenCalled();
  act(() => { result.current.sendToAgent(); });
  expect(onSend.mock.calls[0]?.[1]).toMatchObject({ fields: { to: [nora] } });
});
