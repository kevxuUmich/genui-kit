import type { Decision, FillLine } from "@kevinxu-cmd/genui-kit";
import { TransportError, type AllowanceTransport, type Transport } from "@kevinxu-cmd/genui-kit/react";
import { expect, test, vi } from "vitest";
import { LIVE_WAIT_MS, demoTransport } from "./transport";

const signal = new AbortController().signal;
const decision = (source: Decision["source"]): Decision => ({ action: "none", probabilities: { none: 1 }, source, model: null });
const line = (ms: number): FillLine => ({ step: "parse", fields: {}, ms });
const LIVE = line(1);
const LOCAL = line(2);
const never = <T>() => new Promise<T>(() => undefined);

async function* lines(...items: FillLine[]): AsyncGenerator<FillLine> {
  for (const item of items) yield await Promise.resolve(item);
}

async function* stalled(): AsyncGenerator<FillLine> {
  yield await never<FillLine>();
}

function fake(source: Decision["source"], fillLine: FillLine) {
  return {
    decide: vi.fn<Transport["decide"]>(() => Promise.resolve(decision(source))),
    fill: vi.fn<Transport["fill"]>(() => lines(fillLine)),
    context: vi.fn<Transport["context"]>(() => Promise.resolve({ context: null, account: null })),
    run: vi.fn<Transport["run"]>(() => Promise.resolve({ ok: true, result: source })),
    observe: vi.fn<Transport["observe"]>(() => Promise.resolve()),
    undo: vi.fn<AllowanceTransport["undo"]>(() => Promise.resolve({ ok: true })),
  };
}

function gates() {
  const waits: number[] = [];
  const opened: AbortController[] = [];
  const wait = (ms: number) => {
    waits.push(ms);
    const gate = new AbortController();
    opened.push(gate);
    return gate.signal;
  };
  return { waits, wait, lapse: (index: number) => opened[index]?.abort() };
}

const decide = async (t: Transport, text: string, messageId: string) => (await t.decide(text, { signal, messageId, timeZone: "UTC" })).source;

test("a cap keeps the visit local, and a limit sends only that message local", async () => {
  const live = fake("model", LIVE);
  const t = demoTransport(live, fake("offline", LOCAL));
  live.decide.mockRejectedValueOnce(new TransportError(429, "limit"));
  expect(await decide(t, "hi there you", "m1")).toBe("offline");
  expect(await decide(t, "hi there you", "m1")).toBe("offline");
  expect(await decide(t, "hi again", "m2")).toBe("model");
  expect([t.pathOf("m1"), t.pathOf("m2")]).toEqual(["local", "live"]);
  live.decide.mockRejectedValueOnce(new TransportError(429, "cap"));
  expect(await decide(t, "one more", "m3")).toBe("offline");
  expect(await decide(t, "and another", "m4")).toBe("offline");
  expect([t.pathOf("m2"), t.pathOf("m4")]).toEqual(["local", "local"]);
  expect(live.decide).toHaveBeenCalledTimes(3);
});

test("a request with no answer in 4 seconds goes local", async () => {
  const live = fake("model", LIVE);
  const clock = gates();
  const t = demoTransport(live, fake("offline", LOCAL), { wait: clock.wait });
  const heard = vi.fn();
  t.subscribe(heard);
  live.decide.mockReturnValueOnce(never());
  const pending = t.decide("hi there you", { signal, messageId: "m1", timeZone: "UTC" });
  clock.lapse(0);
  expect((await pending).source).toBe("offline");
  live.fill.mockReturnValueOnce(stalled());
  const first = t.fill({ text: "hi", action: "send_email" }, { signal, messageId: "m2", timeZone: "UTC" })[Symbol.asyncIterator]().next();
  clock.lapse(1);
  expect(await first).toEqual({ done: false, value: LOCAL });
  expect([t.pathOf("m1"), t.pathOf("m2"), clock.waits]).toEqual(["local", "local", [LIVE_WAIT_MS, LIVE_WAIT_MS]]);
  expect(LIVE_WAIT_MS).toBe(4000);
  expect(heard).toHaveBeenCalledTimes(2);
});

test("a fill that has begun live stays live, and a request the composer cancels moves nothing", async () => {
  const live = fake("model", LIVE);
  const t = demoTransport(live, fake("offline", LOCAL));
  live.fill.mockReturnValueOnce(
    (async function* () {
      yield await Promise.resolve(LIVE);
      throw new TransportError(500, "server");
    })(),
  );
  const seen: FillLine[] = [];
  const reading = (async () => {
    for await (const item of t.fill({ text: "hi", action: "send_email" }, { signal, messageId: "m1", timeZone: "UTC" })) seen.push(item);
  })();
  await expect(reading).rejects.toThrow(TransportError);
  expect(seen).toEqual([LIVE]);
  const cancel = new AbortController();
  live.decide.mockImplementationOnce(() => {
    cancel.abort();
    return Promise.reject(new DOMException("The request was cancelled.", "AbortError"));
  });
  await expect(t.decide("hi", { signal: cancel.signal, messageId: "m2", timeZone: "UTC" })).rejects.toThrow("cancelled");
  expect([t.pathOf("m1"), t.pathOf("m2")]).toEqual(["live", "live"]);
});

test("a missing live run receipt cannot turn into a second, local run, even after the route switches", async () => {
  const live = fake("model", LIVE);
  const local = fake("offline", LOCAL);
  const clock = gates();
  const t = demoTransport(live, local, { wait: clock.wait });
  const request = { key: "submitted-key", text: "send", action: "send_email", fields: {} };
  const options = { signal, messageId: "m1", timeZone: "UTC" };
  live.run.mockReturnValueOnce(never());
  const pending = t.run(request, options);
  clock.lapse(0);
  await expect(pending).rejects.toMatchObject({ status: 408 });
  live.decide.mockRejectedValueOnce(new TransportError(429, "cap"));
  await decide(t, "hi there", "m1");
  await expect(t.run(request, options)).resolves.toEqual({ ok: true, result: "model" });
  expect(local.run).not.toHaveBeenCalled();
});

test("a live run refusal or ambiguous failure reaches the person without replay", async () => {
  const live = fake("model", LIVE);
  const local = fake("offline", LOCAL);
  const t = demoTransport(live, local);
  for (const error of [new TransportError(403, "forbidden"), new TransportError(503, "server"), new TypeError("offline")]) {
    live.run.mockRejectedValueOnce(error);
    const request = { key: error.message, text: "send", action: "send_email", fields: {} };
    await expect(t.run(request, { signal, messageId: "m1", timeZone: "UTC" })).rejects.toBe(error);
  }
  expect(local.run).not.toHaveBeenCalled();
});

test("a canceled decision and fill cannot switch a message to local when the provider never replies", async () => {
  const live = fake("model", LIVE);
  const local = fake("offline", LOCAL);
  const clock = gates();
  const transport = demoTransport(live, local, { wait: clock.wait });
  live.decide.mockReturnValueOnce(never());
  live.fill.mockReturnValueOnce(stalled());
  const controller = new AbortController();
  const options = { signal: controller.signal, messageId: "draft", timeZone: "UTC" };
  const deciding = transport.decide("email Sam", options);
  const reading = transport.fill({ text: "email Sam", action: "send_email" }, options)[Symbol.asyncIterator]().next();
  controller.abort();
  clock.lapse(0);
  clock.lapse(1);
  const outcomes = await Promise.allSettled([deciding, reading]);
  expect(outcomes).toMatchObject([{ status: "rejected", reason: { name: "AbortError" } }, { status: "rejected", reason: { name: "AbortError" } }]);
  expect(transport.pathOf("draft")).toBe("live");
  expect(local.decide).not.toHaveBeenCalled();
  expect(local.fill).not.toHaveBeenCalled();
});

test("undo stays on the page, even for a run that went live", async () => {
  const live = fake("model", LIVE);
  const local = fake("offline", LOCAL);
  const t = demoTransport(live, local);
  const options = { signal, messageId: "m1", timeZone: "UTC" };
  await t.run({ key: "submitted-key", text: "hold an hour", action: "create_event", fields: {} }, options);
  expect(live.run).toHaveBeenCalledTimes(1);
  await expect(t.undo({ action: "create_event", key: "submitted-key" }, options)).resolves.toEqual({ ok: true });
  expect(local.undo).toHaveBeenCalledWith({ action: "create_event", key: "submitted-key" }, options);
  expect(live.undo).not.toHaveBeenCalled();
});

test("a calculation is decided and filled in the browser, so it costs no model call", async () => {
  const live = fake("model", LIVE);
  const local = fake("offline", LOCAL);
  const t = demoTransport(live, local);
  expect(await decide(t, "245", "m1")).toBe("offline");
  expect(await decide(t, "245 * 3", "m1")).toBe("pin");
  const filled: FillLine[] = [];
  for await (const item of t.fill({ text: "245 * 3", action: "calculate" }, { signal, messageId: "m1", timeZone: "UTC" })) filled.push(item);
  expect(filled).toEqual([LOCAL]);
  expect(live.decide).not.toHaveBeenCalled();
  expect(live.fill).not.toHaveBeenCalled();
  expect(await decide(t, "245 people for lunch", "m1")).toBe("model");
});
