import { act, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { uncertainRun, type FillLine, type Reason } from "../../src/core";
import { useComposer } from "../../src/react";
import { HOLD, TEXT, advance, dana, described, end, fail, fakeAllowances, fakeTransport, filled, flush, held, key, renderComposer, settle, sure } from "./fakes";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

type App = ReturnType<typeof start>;
const guest: FillLine = { step: "lookup", field: "guests", query: "dana", value: dana, ms: 40 };
const social: Reason = { kind: "social", reaches: [{ id: dana.id, label: dana.label }] };
const fields = { title: "Focus time", start: "2026-12-25T14:00", end: "2026-12-25T15:00" };

function start(overrides: Parameters<typeof renderComposer>[1] = {}) {
  const f = fakeTransport();
  const transport = { ...f.transport, undo: fakeAllowances().transport.undo };
  return { f, ...renderComposer(transport, { config: described, ...overrides }) };
}

async function shown({ f, result }: Pick<App, "f" | "result">, text = HOLD, action = "create_event") {
  act(() => { result.current.setText(text); });
  await advance(120);
  await settle(f.decide(0), sure(action));
}

const press = ({ result }: Pick<App, "result">) => { act(() => { result.current.onKeyDown(key("Enter")); }); };

async function entered(overrides?: Parameters<typeof start>[0]) {
  const app = start(overrides);
  await shown(app);
  press(app);
  return app;
}

test("Enter runs a private, reversible action by itself once every field has arrived", async () => {
  const { f, result } = await entered();
  expect(result.current.card).toMatchObject({ stage: "open", runsAlone: true, reasons: [], filling: true });
  await flush(() => { f.fill(0).push(...held); });
  expect(result.current.card).toMatchObject({ stage: "open", canConfirm: true });
  expect(f.transport.run).not.toHaveBeenCalled();
  await flush(() => { f.fill(0).push(end); });
  expect(result.current.card?.stage).toBe("running");
  expect(f.transport.run.mock.calls.map(([request]) => request)).toEqual([{ action: "create_event", fields, key: expect.any(String) as string, text: HOLD, auto: true }]);
  await settle(f.run(0), { ok: true, result: "event-1" });
  expect(result.current).toMatchObject({ text: "", card: { stage: "done", result: "event-1", reasons: [], undo: "ready" } });
  expect(f.transport.run).toHaveBeenCalledOnce();
});

test("a fill that finished before Enter runs at once, and act() does what Enter does", async () => {
  const { f, result } = start();
  await shown({ f, result });
  await advance(280);
  await flush(() => { f.fill(0).push(...held, end); });
  expect(f.transport.run).not.toHaveBeenCalled();
  act(() => { result.current.act(); });
  expect(result.current.card?.stage).toBe("running");
  expect(f.transport.run.mock.calls[0]?.[0]).toMatchObject({ auto: true, fields });
});

test("act() confirms an open card and sends a message that has no card", async () => {
  const { f, result, onSend } = start();
  act(() => { result.current.setText("hello there"); });
  act(() => { result.current.act(); });
  expect(onSend).toHaveBeenCalledWith("hello there", null);
  await shown({ f, result }, TEXT, "send_email");
  act(() => { result.current.act(); });
  await flush(() => { f.fill(0).push(...filled, end); });
  act(() => { result.current.act(); });
  expect(f.transport.run.mock.calls[0]?.[0]).not.toHaveProperty("auto");
});

test("review() opens the card and leaves it for a confirm", async () => {
  const { f, result } = start();
  await shown({ f, result });
  act(() => { result.current.review(); });
  await flush(() => { f.fill(0).push(...held, end); });
  expect(result.current.card).toMatchObject({ stage: "open", canConfirm: true });
  expect(f.transport.run).not.toHaveBeenCalled();
  act(() => { result.current.confirm(); });
  expect(f.transport.run.mock.calls[0]?.[0]).not.toHaveProperty("auto");
});

test("a guest the fill finds late makes the event social, so it waits and says who it reaches", async () => {
  const { f, result } = await entered();
  await flush(() => { f.fill(0).push(...held); });
  expect(result.current.card?.runsAlone).toBe(true);
  await flush(() => { f.fill(0).push(guest, end); });
  expect(result.current.card).toMatchObject({ stage: "open", canConfirm: true, runsAlone: false, reasons: [social] });
  expect(f.transport.run).not.toHaveBeenCalled();
});

const cancellations: Record<string, (app: App) => void> = {
  "edits a field": ({ result }) => { result.current.card?.props.set({ title: "Deep work" }); },
  "clears a field": ({ result }) => { result.current.card?.props.set({ guests: null }); },
  "types": ({ result }) => { result.current.setText(`${HOLD} please`); },
  "forces another action and returns": ({ result }) => {
    result.current.force("post_message");
    result.current.force("create_event");
  },
};

test.each(Object.entries(cancellations))("it waits for a confirm when the person %s after Enter", async (_name, cancel) => {
  const app = await entered();
  const { f, result } = app;
  act(() => { cancel(app); });
  await advance(400);
  const last = f.transport.fill.mock.calls.length - 1;
  await flush(() => { f.fill(last).push(...held, end); });
  expect(result.current.card).toMatchObject({ action: "create_event", stage: "open", canConfirm: true });
  expect(f.transport.run).not.toHaveBeenCalled();
  press(app);
  expect(f.transport.run).toHaveBeenCalledOnce();
  expect(f.transport.run.mock.calls[0]?.[0]).not.toHaveProperty("auto");
});

test("it waits while a pick is open, and picking leaves it for a confirm", async () => {
  const { f, result } = await entered();
  const other = { ...dana, id: "c-ortiz", label: "Dana Ortiz" };
  const question: FillLine = { step: "lookup", field: "guests", query: "dana", candidates: [dana, other], ms: 40 };
  await flush(() => { f.fill(0).push(...held, question, { ...end, picks: ["guests"] }); });
  expect(result.current.card).toMatchObject({ stage: "open", canConfirm: false });
  act(() => { result.current.pick("guests", dana); });
  expect(result.current.card).toMatchObject({ canConfirm: true, reasons: [social] });
  expect(f.transport.run).not.toHaveBeenCalled();
});

test("a dismissed card never runs", async () => {
  const { f, result } = await entered();
  act(() => { result.current.dismiss(); });
  await flush(() => { f.fill(0).push(...held, end); });
  await advance(1000);
  expect(result.current.card).toBeNull();
  expect(f.transport.run).not.toHaveBeenCalled();
});

test("a fill that is cut leaves the card for a confirm, even with every field in place", async () => {
  const { f, result } = await entered();
  await flush(() => { f.fill(0).push(...held); });
  await flush(() => { f.fill(0).close(); });
  expect(result.current.card).toMatchObject({ stage: "open", canConfirm: true, runsAlone: false });
  expect(f.transport.run).not.toHaveBeenCalled();
});

test("a field the fill could not find leaves the card open and names it", async () => {
  const { f, result } = await entered();
  await flush(() => { f.fill(0).push(...held.slice(0, 1), end); });
  expect(result.current.card).toMatchObject({ stage: "open", runsAlone: false, reasons: [{ kind: "incomplete", fields: ["title"] }] });
  expect(f.transport.run).not.toHaveBeenCalled();
});

test("a second Enter never runs it twice, before the fill ends or after", async () => {
  const app = start();
  const { f, result } = app;
  await shown(app);
  act(() => {
    result.current.onKeyDown(key("Enter"));
    result.current.onKeyDown(key("Enter"));
  });
  await flush(() => { f.fill(f.transport.fill.mock.calls.length - 1).push(...held); });
  press(app);
  await flush(() => { f.fill(f.transport.fill.mock.calls.length - 1).push(end); });
  press(app);
  expect(f.transport.run).toHaveBeenCalledOnce();
  expect(f.transport.run.mock.calls[0]?.[0]).not.toHaveProperty("auto");
  await settle(f.run(0), { ok: true, result: null });
  press(app);
  expect(f.transport.run).toHaveBeenCalledOnce();
});

test("a double Enter on a finished fill runs once", async () => {
  const app = start();
  const { f, result } = app;
  await shown(app);
  await advance(280);
  await flush(() => { f.fill(0).push(...held, end); });
  act(() => {
    result.current.onKeyDown(key("Enter"));
    result.current.onKeyDown(key("Enter"));
  });
  press(app);
  expect(f.transport.run).toHaveBeenCalledOnce();
});

test("strict mode runs it once", async () => {
  const f = fakeTransport();
  const transport = { ...f.transport, undo: fakeAllowances().transport.undo };
  const { result } = renderHook(() => useComposer({ config: described, transport, who: { org: "o1", user: "u1" }, onSend: vi.fn() }), { wrapper: StrictMode });
  await shown({ f, result });
  press({ result });
  await flush(() => { f.fill(f.transport.fill.mock.calls.length - 1).push(...held, end); });
  expect(f.transport.run).toHaveBeenCalledOnce();
});

test("a server refusal reopens the card with its reasons, and only a confirm runs it after that", async () => {
  const app = await entered();
  const { f, result } = app;
  await flush(() => { f.fill(0).push(...held, end); });
  const reasons: Reason[] = [{ kind: "money", money: { amount: 40, currency: "USD" } }];
  await settle(f.run(0), { ok: false, mayHaveRun: false, error: "Ask first.", reasons });
  expect(result.current).toMatchObject({ text: HOLD, card: { stage: "open", canConfirm: true, runsAlone: false, reasons, error: null, errorCode: null } });
  await advance(1000);
  expect([f.transport.run, f.transport.fill].map((spy) => spy.mock.calls.length)).toEqual([1, 1]);
  press(app);
  const [first, second] = f.transport.run.mock.calls.map(([request]) => request);
  expect(second).toEqual({ action: "create_event", fields, key: first?.key, text: HOLD });
  await settle(f.run(1), { ok: true, result: null });
  expect(result.current.card).toMatchObject({ stage: "done", reasons: [] });
});

test("text typed while the server refuses is filled again before anything can run", async () => {
  const { f, result } = await entered();
  await flush(() => { f.fill(0).push(...held, end); });
  act(() => { result.current.setText("hold friday 4 to 5 for focus"); });
  await settle(f.run(0), { ok: false, mayHaveRun: false, error: "Ask first.", reasons: [social] });
  expect(result.current.card).toMatchObject({ stage: "open", canConfirm: false, runsAlone: false });
  await advance(400);
  await flush(() => { f.fill(1).push(...held, end); });
  expect(f.transport.run).toHaveBeenCalledOnce();
  act(() => { result.current.confirm(); });
  expect(f.transport.run.mock.calls[1]?.[0]).toMatchObject({ text: "hold friday 4 to 5 for focus" });
});

test("a lost answer may have run, and the next Enter only checks", async () => {
  const onError = vi.fn();
  const app = await entered({ onError });
  const { f, result } = app;
  await flush(() => { f.fill(0).push(...held, end); });
  await fail(f.run(0), new TypeError("Load failed"));
  expect(onError.mock.calls.map(([op]: unknown[]) => op)).toEqual(["run"]);
  expect(result.current.card).toMatchObject({ stage: "failed", error: uncertainRun.error, errorCode: "may_have_run" });
  await advance(1000);
  expect(f.transport.run).toHaveBeenCalledOnce();
  press(app);
  const [first, second] = f.transport.run.mock.calls.map(([request]) => request);
  expect(second).toEqual({ action: "create_event", fields, key: first?.key, text: HOLD, checkOnly: true });
});

test("a run that definitely failed waits for the person instead of trying alone again", async () => {
  const { f, result } = await entered();
  await flush(() => { f.fill(0).push(...held, end); });
  await settle(f.run(0), { ok: false, error: "The action did not run." });
  await advance(1000);
  expect(result.current.card).toMatchObject({ stage: "failed", errorCode: "did_not_run" });
  expect(f.transport.run).toHaveBeenCalledOnce();
});

test("nothing runs after the composer unmounts", async () => {
  const { f, unmount } = await entered();
  await flush(() => { f.fill(0).push(...held); });
  unmount();
  await flush(() => { f.fill(0).push(end); });
  expect(f.transport.run).not.toHaveBeenCalled();
});

test("switching user before the fill ends runs nothing for either of them", async () => {
  const f = fakeTransport();
  const transport = { ...f.transport, undo: fakeAllowances().transport.undo };
  const { result, rerender } = renderHook(({ user }) => useComposer({ config: described, transport, who: { org: "o1", user }, onSend: vi.fn() }), { initialProps: { user: "u1" } });
  await shown({ f, result });
  press({ result });
  await flush(() => { f.fill(0).push(...held); });
  rerender({ user: "u2" });
  await flush(() => { f.fill(0).push(end); });
  expect(f.transport.run).not.toHaveBeenCalled();
  expect(result.current).toMatchObject({ text: "", card: null });
});

test("without a way to undo, a reversible action waits and says why", async () => {
  const f = fakeTransport();
  const onError = vi.fn();
  const { result } = renderComposer(f.transport, { config: described, onError });
  await shown({ f, result });
  press({ result });
  await flush(() => { f.fill(0).push(...held, end); });
  expect(result.current.card).toMatchObject({ stage: "open", canConfirm: true, runsAlone: false, reasons: [{ kind: "irreversible" }], undo: "none" });
  act(() => { result.current.confirm(); });
  await settle(f.run(0), { ok: true, result: null });
  act(() => { result.current.undo(); });
  expect(result.current.card).toMatchObject({ stage: "done", undo: "none" });
  expect(onError).not.toHaveBeenCalled();
});

test("an action the app never described asks as it always has", async () => {
  const app = start();
  const { f, result } = app;
  await shown(app, "tell the team the build is green", "post_message");
  expect(result.current.card).toMatchObject({ runsAlone: false });
  press(app);
  const channel = { ...dana, id: "team", label: "team" };
  await flush(() => { f.fill(0).push({ step: "lookup", field: "channel", query: "team", value: channel, ms: 5 }, { step: "texts", fields: { message: "The build is green." }, ms: 5 }, end); });
  expect(result.current.card).toMatchObject({ stage: "open", canConfirm: true, runsAlone: false, reasons: [{ kind: "undescribed" }] });
  expect(f.transport.run).not.toHaveBeenCalled();
  press(app);
  await settle(f.run(0), { ok: true, result: null });
  expect(result.current.card?.undo).toBe("none");
});
