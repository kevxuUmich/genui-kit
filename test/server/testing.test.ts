import { setImmediate as nextTurn } from "node:timers/promises";
import { afterEach, expect, test, vi } from "vitest";
import type { Bindings } from "../../src/server";
import { assertIdempotentRun } from "../../src/server/testing";
import { config } from "../fixtures/config";
import { gate } from "../schedule";
import { bindings, post } from "./request";

const fields = { title: "Planning", start: "10:00", end: "11:00" };
const request = () => post({ op: "run", key: crypto.randomUUID(), action: "create_event", fields, text: "schedule planning", timeZone: "Europe/Paris" });

function fixture(deduplicate: boolean) {
  const events: string[] = [];
  const keys: string[] = [];
  const makeBindings = vi.fn(() => bindings({
    run: {
      create_event: async (input, ctx) => {
        expect(input).toEqual(fields);
        expect(ctx.timeZone).toBe("Europe/Paris");
        keys.push(ctx.key);
        if (!deduplicate || !events.includes(ctx.key)) events.push(ctx.key);
        return { id: ctx.key };
      },
    },
  }));
  return { probe: { config, makeBindings, request: request(), countEffects: () => events.length }, keys };
}

function probeFor(create_event: Bindings["run"][string], countEffects: () => number) {
  return { config, makeBindings: () => bindings({ run: { create_event } }), countEffects, request: request() };
}

afterEach(() => { vi.restoreAllMocks(); });

test("two independent handlers race and a third recovers the same result after a lost response", async () => {
  const { probe, keys } = fixture(true);
  await assertIdempotentRun(probe);
  expect(probe.makeBindings).toHaveBeenCalledTimes(3);
  expect(keys).toHaveLength(3);
  expect(new Set(keys).size).toBe(1);
  expect(probe.request.bodyUsed).toBe(false);
});

test("even reusing the bindings cannot share a handler cache and hide duplicate effects", async () => {
  const { probe } = fixture(false);
  const shared = probe.makeBindings();
  await expect(assertIdempotentRun({ ...probe, makeBindings: () => shared })).rejects.toThrow(/effects/u);
});

test("an existing receipt cannot make the probe pass", async () => {
  const { probe } = fixture(true);
  await expect(assertIdempotentRun({ ...probe, countEffects: async () => 1 })).rejects.toThrow(/fresh key/u);
  expect(probe.makeBindings).not.toHaveBeenCalled();
});

test("a binding with one effect must recover the original result", async () => {
  let calls = 0;
  const probe = probeFor(async () => ({ receipt: ++calls }), () => Number(calls > 0));
  await expect(assertIdempotentRun(probe)).rejects.toThrow(/result/u);
});

test("a concurrent request can report uncertainty if a later handler recovers the receipt", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  let calls = 0;
  const probe = probeFor(async () => {
    if (++calls === 2) throw new Error("pending");
    return null;
  }, () => Number(calls > 0));
  await assertIdempotentRun(probe);
  expect(calls).toBe(3);
});

test("a rejected or malformed request fails before the probe attempts a replay", async () => {
  const { probe } = fixture(true);
  await expect(assertIdempotentRun({ ...probe, request: post({ op: "decide", text: "something", timeZone: "UTC" }) })).rejects.toThrow(/run request/u);
  expect(probe.makeBindings).not.toHaveBeenCalled();
  const makeBindings = () => bindings({ allowed: async () => false });
  await expect(assertIdempotentRun({ ...probe, makeBindings })).rejects.toThrow(/403/u);
});

test("a race failure waits for the other handler before the sandbox can be cleaned up", async () => {
  let calls = 0;
  const delayed = gate<string>();
  const probe = probeFor(async () => {
    if (++calls === 1) throw new Response(null, { status: 403 });
    return delayed.wait();
  }, () => 0);
  const rejection = assertIdempotentRun(probe).catch((error: unknown) => error);
  await delayed.started;
  const waiting = await Promise.race([rejection, nextTurn("pending")]);
  delayed.resolve("ok");
  expect(waiting).toBe("pending");
  expect(await rejection).toMatchObject({ message: expect.stringContaining("403") as unknown });
});

test("a second effect created only on replay fails even when all receipts match", async () => {
  let effects = 0;
  let calls = 0;
  const probe = probeFor(async () => {
    if (++calls !== 2) effects += 1;
    return "same";
  }, () => effects);
  await expect(assertIdempotentRun(probe)).rejects.toThrow(/2 effects after replay/u);
});

test("one destination effect cannot hide duplicate conversation records", async () => {
  const { probe } = fixture(true);
  const records: string[] = [];
  const makeBindings = () => bindings({
    ...probe.makeBindings(),
    record: async (_, ctx) => { records.push(ctx.key); },
  });
  await expect(assertIdempotentRun({ ...probe, makeBindings, countRecords: () => records.length })).rejects.toThrow(/one conversation record/u);
  expect(records).toHaveLength(3);
});

test("a configured lookup must recover the original receipt on a new handler without executing", async () => {
  const { probe, keys } = fixture(true);
  const makeBindings = (): Bindings => ({
    ...probe.makeBindings(),
    reconcile: { create_event: async () => ({ status: "succeeded", result: "wrong" }) },
  });
  await expect(assertIdempotentRun({ ...probe, makeBindings })).rejects.toThrow(/reconciliation/u);
  expect(keys).toHaveLength(3);
});
