import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { JsonObject } from "../../src/core";
import { useComposer } from "../../src/react";
import { config } from "../fixtures/config";
import { TEXT, advance, dana, end, fakeStore, fakeTransport, filled, flush, key, nextFrame, renderComposer, settle, sure, withContext } from "./fakes";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

async function committed(f: ReturnType<typeof fakeTransport>, result: { current: { setText(text: string): void } }, text = TEXT, index = 0) {
  act(() => { result.current.setText(text); });
  await advance(120);
  await settle(f.decide(index), sure("send_email"));
}

test("decides 120ms after the last keystroke, and aborts the decision before", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  act(() => { result.current.setText("email dana"); });
  await advance(100);
  act(() => { result.current.setText(TEXT); });
  await advance(119);
  expect(f.transport.decide).not.toHaveBeenCalled();
  await advance(1);
  expect(f.transport.decide.mock.calls.map(([text]) => text)).toEqual([TEXT]);
  act(() => { result.current.setText(`${TEXT} now`); });
  expect(f.transport.decide.mock.calls[0]?.[1].signal.aborted).toBe(true);
  await settle(f.decide(0), sure("send_email"));
  expect(result.current.card).toBeNull();
  await advance(120);
  await settle(f.decide(1), sure("send_email"));
  expect(result.current.card?.action).toBe("send_email");
});

test("a cached decision answers on the next frame with no request", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  await committed(f, result);
  act(() => { result.current.setText("hello"); });
  await advance(120);
  await settle(f.decide(1), sure("none"));
  expect(result.current.card).toBeNull();
  act(() => { result.current.setText("Email dana the Q3 deck!"); });
  expect(result.current.card).toBeNull();
  await nextFrame();
  expect(result.current.card?.action).toBe("send_email");
  await advance(500);
  expect(f.transport.decide).toHaveBeenCalledTimes(2);
});

test("a pin answers at once and the model still runs; a correction answers at once and it does not", async () => {
  const f = fakeTransport();
  const store = fakeStore([{ text: "ping the team about lunch", action: "post_message", savedAt: 1 }]);
  const { result } = renderComposer(f.transport, { corrections: store });
  await flush();
  act(() => { result.current.setText("send an email to dana"); });
  expect(result.current.card?.action).toBe("send_email");
  expect(result.current.line?.source).toBe("pin");
  await advance(120);
  expect(f.transport.decide).toHaveBeenCalledTimes(1);
  act(() => { result.current.setText("Ping the team about lunch."); });
  expect(result.current.card?.action).toBe("post_message");
  expect(result.current.line?.source).toBe("user");
  await advance(1000);
  expect(f.transport.decide).toHaveBeenCalledTimes(1);
});

test("the fill starts 400ms after the last keystroke on a committed answer, and at once on Enter", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  await committed(f, result);
  await advance(279);
  expect(f.transport.fill).not.toHaveBeenCalled();
  await advance(1);
  expect(f.transport.fill.mock.calls[0]?.[0]).toEqual({ text: TEXT, action: "send_email" });
  expect(result.current.card?.filling).toBe(true);
  act(() => { result.current.setText("email sam the notes"); });
  expect(f.transport.fill.mock.calls[0]?.[1].signal.aborted).toBe(true);
  expect(result.current.card?.filling).toBe(false);
  await advance(120);
  await settle(f.decide(1), sure("send_email"));
  const enter = key("Enter");
  act(() => { result.current.onKeyDown(enter); });
  expect(enter.preventDefault).toHaveBeenCalled();
  expect(result.current.card?.stage).toBe("open");
  expect(f.transport.fill.mock.calls.map(([request]) => request.text)).toEqual([TEXT, "email sam the notes"]);
  await advance(1000);
  expect(f.transport.fill).toHaveBeenCalledTimes(2);
});

test("a stream cut halfway stops filling and keeps what arrived", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  await committed(f, result);
  act(() => { result.current.onKeyDown(key("Enter")); });
  await flush(() => { f.fill(0).push({ step: "texts", fields: { subject: "Q3 deck", body: "Here it is." }, ms: 900 }); });
  expect(result.current.card).toMatchObject({ filling: true, props: { fields: { subject: "Q3 deck", body: "Here it is." } } });
  await flush(() => { f.fill(0).close(); });
  expect(result.current.card).toMatchObject({ filling: false, missing: ["to"], canConfirm: false });
  expect(result.current.card?.props.fields).toEqual({ subject: "Q3 deck", body: "Here it is." });
  expect(result.current.line?.steps).toEqual([{ step: "texts", ms: 900 }]);
  act(() => result.current.card?.props.set({ to: [dana] }));
  expect(result.current.card?.canConfirm).toBe(true);
});

test("a context answer that never comes leaves the card drawing without it, and Confirm still runs", async () => {
  const f = fakeTransport();
  const contextQuery = (fields: JsonObject) => ({ to: fields["to"] ?? null });
  const { result } = renderComposer(f.transport, { config: withContext(contextQuery) });
  await committed(f, result);
  expect(f.transport.context.mock.calls.map(([request]) => request)).toEqual([{ action: "send_email", query: { to: null } }]);
  act(() => { result.current.onKeyDown(key("Enter")); });
  await flush(() => { f.fill(0).push(...filled, end); });
  expect(f.transport.context.mock.calls.map(([request]) => request.query)).toEqual([{ to: null }, { to: [dana] }]);
  expect(f.transport.context.mock.calls[0]?.[1].signal.aborted).toBe(true);
  await settle(f.context(0), { context: { busy: ["late"] }, account: null });
  expect(result.current.card?.props.context).toBeUndefined();
  expect(result.current.card?.canConfirm).toBe(true);
  act(() => { result.current.onKeyDown(key("Enter")); });
  expect(f.transport.run.mock.calls[0]?.[0]).toEqual({
    action: "send_email",
    fields: { to: [dana], subject: "Q3 deck", body: "Here it is." },
    key: expect.any(String) as string,
    text: TEXT,
  });
  await settle(f.run(0), { ok: true, result: { id: "msg-1" } });
  expect(result.current.card).toMatchObject({ stage: "done", result: { id: "msg-1" }, props: { mode: "record" } });
  expect(result.current.text).toBe("");
});

test("every request the composer makes carries the person's time zone", async () => {
  const f = fakeTransport();
  const contextQuery = (fields: JsonObject) => ({ to: fields["to"] ?? null });
  const { result } = renderComposer(f.transport, { config: withContext(contextQuery), timeZone: "Asia/Tokyo" });
  await committed(f, result);
  act(() => { result.current.onKeyDown(key("Enter")); });
  await flush(() => { f.fill(0).push(...filled, end); });
  act(() => { result.current.onKeyDown(key("Enter")); });
  const s = fakeTransport();
  const shadow = renderComposer(s.transport, { shadow: true, timeZone: "Asia/Tokyo" });
  await committed(s, shadow.result);
  act(() => { shadow.result.current.onKeyDown(key("Enter")); });
  await flush();
  const sent = [f.transport.decide, f.transport.fill, f.transport.context, f.transport.run, s.transport.observe];
  expect(sent.map((spy) => spy.mock.calls.map((call) => call[1].timeZone))).toEqual([
    ["Asia/Tokyo"],
    ["Asia/Tokyo"],
    ["Asia/Tokyo", "Asia/Tokyo"],
    ["Asia/Tokyo"],
    ["Asia/Tokyo"],
  ]);
});

test("context is asked when a card first shows and again only when its query's value changes", async () => {
  const f = fakeTransport();
  const contextQuery = (fields: JsonObject) => (Array.isArray(fields["to"]) ? { people: fields["to"].length } : null);
  const { result } = renderComposer(f.transport, { config: withContext(contextQuery) });
  await committed(f, result);
  act(() => result.current.card?.props.set({ subject: "Q3" }));
  act(() => result.current.card?.props.set({ to: [dana] }));
  act(() => result.current.card?.props.set({ to: [{ ...dana, label: "Dana L." }] }));
  expect(f.transport.context.mock.calls.map(([request]) => request.query)).toEqual([null, { people: 1 }]);
  await settle(f.context(1), { context: { free: true }, account: { id: "a-1", label: "you@company.example" } });
  expect(result.current.card).toMatchObject({ props: { context: { free: true } }, account: { id: "a-1" } });
});

test("a context answer for a card that was replaced never lands on the card that replaced it", async () => {
  const f = fakeTransport();
  const nothing = () => null;
  const actions = { ...config.actions, send_email: { ...config.actions.send_email, contextQuery: nothing }, post_message: { ...config.actions.post_message, contextQuery: nothing } };
  const both = { ...config, actions };
  const { result } = renderComposer(f.transport, { config: both });
  await committed(f, result);
  act(() => { result.current.setText("tell the team the build is green"); });
  await advance(120);
  await settle(f.decide(1), sure("post_message", 0.95));
  expect(f.transport.context.mock.calls.map(([request]) => request.action)).toEqual(["send_email", "post_message"]);
  await settle(f.context(0), { context: { from: "send_email" }, account: { id: "a-1", label: "mail" } });
  expect(result.current.card).toMatchObject({ action: "post_message", account: null });
  expect(result.current.card?.props.context).toBeUndefined();
});

test("confirming aborts everything in flight, and a late line is dropped", async () => {
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  act(() => { result.current.setText("send an email to dana"); });
  act(() => { result.current.onKeyDown(key("Enter")); });
  await flush(() => { f.fill(0).push(...filled); });
  await advance(120);
  expect(f.transport.decide).toHaveBeenCalledTimes(1);
  act(() => { result.current.confirm(); });
  expect(f.transport.decide.mock.calls[0]?.[1].signal.aborted).toBe(true);
  expect(f.transport.fill.mock.calls[0]?.[1].signal.aborted).toBe(true);
  expect(result.current.card).toMatchObject({ stage: "running", filling: false });
  await flush(() => { f.fill(0).push({ step: "texts", fields: { subject: "Late" }, ms: 5 }); });
  await settle(f.decide(0), sure("post_message", 0.95));
  expect(result.current.card).toMatchObject({ offer: null, props: { fields: { subject: "Q3 deck" } } });
});

test("a correction is saved on confirm or send after a pick, never at the pick, and a pick clears the cached decision", async () => {
  const f = fakeTransport();
  const store = fakeStore();
  const { result, onSend } = renderComposer(f.transport, { corrections: store });
  act(() => { result.current.setText(TEXT); });
  await advance(120);
  await settle(f.decide(0), sure("post_message"));
  act(() => { result.current.force("send_email"); });
  expect(result.current.card).toMatchObject({ action: "send_email" });
  expect(store.save).not.toHaveBeenCalled();
  act(() => { result.current.setText("hello there"); });
  await advance(120);
  await settle(f.decide(1), sure("none"));
  act(() => { result.current.setText(TEXT); });
  await nextFrame();
  await advance(120);
  expect(f.transport.decide).toHaveBeenCalledTimes(3);
  await settle(f.decide(2), sure("post_message"));
  act(() => { result.current.force("send_email"); });
  act(() => { result.current.sendToAgent(); });
  expect(store.save).toHaveBeenCalledWith(TEXT, "send_email");
  expect(onSend).toHaveBeenCalledWith(TEXT, { action: "send_email", fields: {}, chosenBy: "person" });
  act(() => { result.current.setText("Email sam the notes from Friday"); });
  await advance(120);
  await settle(f.decide(3), sure("post_message"));
  act(() => { result.current.force("send_email"); });
  act(() => { result.current.review(); });
  await flush(() => { f.fill(0).push(...filled, end); });
  act(() => { result.current.confirm(); });
  expect(store.save).toHaveBeenLastCalledWith("email sam the notes from friday", "send_email");
  expect(store.save).toHaveBeenCalledTimes(2);
});

test("Mod+Enter sends to the agent with the card attached, and Shift+Enter and IME composition are left alone", async () => {
  const f = fakeTransport();
  const store = fakeStore();
  const { result, onSend } = renderComposer(f.transport, { corrections: store });
  await committed(f, result);
  const shift = key("Enter", { shiftKey: true });
  const composing = { ...key("Enter"), isComposing: undefined, nativeEvent: { isComposing: true } };
  act(() => {
    result.current.onKeyDown(shift);
    result.current.onKeyDown(composing);
  });
  expect([shift.preventDefault, composing.preventDefault].map((spy) => spy.mock.calls.length)).toEqual([0, 0]);
  expect(result.current.card?.stage).toBe("shown");
  const mod = key("Enter", { ctrlKey: true });
  act(() => { result.current.onKeyDown(mod); });
  expect(mod.preventDefault).toHaveBeenCalled();
  expect(onSend).toHaveBeenCalledWith(TEXT, { action: "send_email", fields: {}, chosenBy: "app" });
  expect(store.save).not.toHaveBeenCalled();
  expect([result.current.text, result.current.card]).toEqual(["", null]);
});

test("Esc dismisses the card for the rest of the message, and the next Enter sends plain text", async () => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport);
  await committed(f, result);
  const escape = key("Escape");
  act(() => { result.current.onKeyDown(escape); });
  expect(escape.preventDefault).toHaveBeenCalled();
  expect([result.current.card, result.current.ui]).toEqual([null, { kind: "input" }]);
  await advance(1000);
  expect(f.transport.fill).not.toHaveBeenCalled();
  act(() => { result.current.onKeyDown(key("Enter")); });
  expect(onSend).toHaveBeenCalledWith(TEXT, null);
});

test("shadow decides on every message, shows nothing, and observes without text", async () => {
  const f = fakeTransport();
  const { result, onSend } = renderComposer(f.transport, { shadow: true });
  await committed(f, result);
  await advance(1000);
  expect([result.current.card, result.current.ui, result.current.line]).toEqual([null, { kind: "input" }, null]);
  expect([f.transport.fill, f.transport.context].map((spy) => spy.mock.calls.length)).toEqual([0, 0]);
  act(() => { result.current.onKeyDown(key("Enter")); });
  expect(onSend).toHaveBeenCalledWith(TEXT, null);
  act(() => { result.current.setText("tell the team the build is green"); });
  act(() => { result.current.onKeyDown(key("Enter")); });
  await settle(f.decide(1), sure("post_message"));
  act(() => { result.current.setText("email sam the notes"); });
  await advance(120);
  await settle(f.decide(2), sure("send_email"));
  act(() => { result.current.setText(""); });
  const events = f.transport.observe.mock.calls.map(([event]) => event);
  expect(events.map(({ action, outcome }) => [action, outcome])).toEqual([["send_email", "sent"], ["post_message", "sent"], ["send_email", "left"]]);
  expect(events[0]).toMatchObject({ source: "model", model: "jev-1" });
  expect(new Set(events.map(({ messageId }) => messageId)).size).toBe(3);
  expect(JSON.stringify(f.transport.observe.mock.calls)).not.toMatch(/dana|team|sam/);
});

test("a textarea wires straight to the composer, and its React key events are read as they come", () => {
  const f = fakeTransport();
  const onSend = vi.fn();
  function Box() {
    const composer = useComposer({ config, transport: f.transport, who: { org: "o1", user: "u1" }, onSend });
    return (
      <textarea
        aria-label="Message"
        value={composer.text}
        onChange={(event) => {
          composer.setText(event.target.value);
        }}
        onKeyDown={composer.onKeyDown}
      />
    );
  }
  render(<Box />);
  const box = screen.getByLabelText("Message");
  fireEvent.change(box, { target: { value: "hello there" } });
  expect([fireEvent.keyDown(box, { key: "Enter", shiftKey: true }), fireEvent.keyDown(box, { key: "Enter", isComposing: true })]).toEqual([true, true]);
  expect(onSend).not.toHaveBeenCalled();
  expect(fireEvent.keyDown(box, { key: "Enter" })).toBe(false);
  expect(onSend).toHaveBeenCalledWith("hello there", null);
  expect(box).toHaveProperty("value", "");
});
