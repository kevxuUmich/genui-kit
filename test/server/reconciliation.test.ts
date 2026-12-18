import { setImmediate as nextTurn } from "node:timers/promises";
import { afterEach, expect, test, vi } from "vitest";
import { uncertainRun, type RunRequest } from "../../src/core";
import { createHandler, type Bindings, type Reconciliation } from "../../src/server";
import { config } from "../fixtures/config";
import { gate, schedules } from "../schedule";
import { bindings, post } from "./request";

const fields = { title: "Planning", start: "10:00", end: "11:00" };
const request = { op: "run", action: "create_event", text: "schedule planning", fields, key: "test-key-123", timeZone: "Asia/Tokyo" } satisfies RunRequest;
const check = { ...request, checkOnly: true };
const receipt = { id: "event-1" };
const success = { ok: true, result: receipt };
const answer = async (response: Response) => await response.json() as unknown;

function setup(extra: Partial<Bindings> = {}) {
  const run = vi.fn(async () => receipt);
  const lookup = vi.fn<() => Promise<Reconciliation>>(async () => ({ status: "unknown" }));
  const record = vi.fn<NonNullable<Bindings["record"]>>(async () => {});
  const make = () => createHandler(config, bindings({
    run: { create_event: run }, reconcile: { create_event: lookup }, record, ...extra,
  }));
  return { make, run, lookup, record, handle: make() };
}

afterEach(() => { vi.restoreAllMocks(); });

test("a fresh handler checks the destination and the original handler can recover too", async () => {
  const { handle, make, run, lookup, record } = setup();
  run.mockRejectedValueOnce(new Response(null, { status: 503 }));
  expect((await handle(post(request))).status).toBe(503);
  expect(lookup).not.toHaveBeenCalled();
  expect(await answer(await handle(post(request)))).toEqual(uncertainRun);
  lookup.mockResolvedValue({ status: "succeeded", result: receipt });
  expect(await answer(await make()(post(check)))).toEqual(success);
  const responses = await Promise.all([handle(post(check)), handle(post(check))]);
  for (const response of responses) expect(await answer(response)).toEqual(success);
  expect(await answer(await handle(post(request)))).toEqual(success);
  expect(lookup).toHaveBeenCalledTimes(3);
  expect(lookup).toHaveBeenCalledWith(fields, expect.objectContaining({ org: "o1", user: "u1", key: request.key, timeZone: "Asia/Tokyo" }));
  expect(record).toHaveBeenCalledTimes(2);
  expect(run).toHaveBeenCalledOnce();
});

test("a check on an empty cache cannot execute, even without a lookup", async () => {
  const { handle, run } = setup({ reconcile: {} });
  expect(await answer(await handle(post(check)))).toEqual(uncertainRun);
  expect(await answer(await handle(post(request)))).toEqual(uncertainRun);
  expect(run).not.toHaveBeenCalled();
});

test("an inconclusive or failed lookup never grants permission to execute", async () => {
  const { handle, lookup, run } = setup();
  vi.spyOn(console, "error").mockImplementation(() => {});
  lookup.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Response(null, { status: 404 }));
  for (const body of [check, request, check]) expect(await answer(await handle(post(body)))).toEqual(uncertainRun);
  expect(run).not.toHaveBeenCalled();
  expect(lookup).toHaveBeenCalledTimes(3);
});

test("only a definitive negative unlocks a subsequent explicit confirmation", async () => {
  const { handle, lookup, run } = setup();
  run.mockRejectedValueOnce(new Response(null, { status: 408 }));
  await handle(post(request));
  lookup.mockResolvedValue({ status: "not_run" });
  expect(await answer(await handle(post(check)))).toMatchObject({ ok: false, mayHaveRun: false });
  expect(run).toHaveBeenCalledOnce();
  expect(await answer(await handle(post(request)))).toEqual(success);
  expect(run).toHaveBeenCalledTimes(2);
});

test("a rejected identity, invalid fields or changed submission cannot access a receipt", async () => {
  const { handle, lookup } = setup({ allowed: async (_, ctx) => ctx.user === "u1" });
  await handle(post(check));
  expect((await handle(post(check, { headers: { "X-User": "u2" } }))).status).toBe(403);
  const invalid = await handle(post({ ...check, fields: {} }));
  expect(invalid.status).toBe(400);
  expect(await answer(invalid)).toEqual({ error: "bad_request" });
  expect((await handle(post({ ...check, text: "changed" }))).status).toBe(409);
  expect(lookup).toHaveBeenCalledOnce();
});

test("a failed record is repaired once on replay without rerunning and keeps the original timestamp", async () => {
  let time = 0;
  const { handle, record, run, lookup } = setup({ now: () => new Date(time++) });
  vi.spyOn(console, "error").mockImplementation(() => {});
  record.mockRejectedValueOnce(new Error("database unavailable"));
  expect(await answer(await handle(post(request)))).toEqual(success);
  await Promise.all([handle(post(request)), handle(post(check))]);
  await handle(post(request));
  expect(record).toHaveBeenCalledTimes(2);
  expect(record.mock.calls[1]?.[0]).toEqual(record.mock.calls[0]?.[0]);
  expect(run).toHaveBeenCalledOnce();
  expect(lookup).not.toHaveBeenCalled();
});

test("a binding conflict uses the same error as a cached conflict", async () => {
  const { handle, run } = setup();
  run.mockRejectedValueOnce(new Response(null, { status: 409 }));
  const response = await handle(post(request));
  expect(response.status).toBe(409);
  expect(await answer(response)).toEqual({ error: "key_conflict" });
  expect(await answer(await handle(post(request)))).toEqual(uncertainRun);
  expect(run).toHaveBeenCalledOnce();
});

test.each(schedules("retry", "check", "lost reply"))("only one effect and one receipt survive $name", async ({ order }) => {
  const { handle, run, lookup, record } = setup();
  const attempt = gate<typeof receipt>();
  const status = gate<Reconciliation>();
  run.mockImplementationOnce(attempt.wait);
  lookup.mockImplementationOnce(status.wait);
  const first = handle(post(request));
  await attempt.started;
  const before = [first];
  const after: Promise<Response>[] = [];
  let uncertain = false;
  for (const event of order) {
    if (event === "lost reply") {
      attempt.reject(new Response(null, { status: 503 }));
      expect((await first).status).toBe(503);
      uncertain = true;
    } else {
      const pending = handle(post(event === "check" ? check : request));
      (uncertain ? after : before).push(pending);
      await nextTurn();
    }
    expect(run).toHaveBeenCalledOnce();
    expect(lookup).toHaveBeenCalledTimes(after.length > 0 ? 1 : 0);
    expect(record).not.toHaveBeenCalled();
  }
  for (const response of await Promise.all(before)) expect(response.status).toBe(503);
  after.push(handle(post(check)));
  await status.started;
  expect((await handle(post({ ...request, text: "different" }))).status).toBe(409);
  status.resolve({ status: "succeeded", result: receipt });
  for (const response of await Promise.all(after)) expect(await answer(response)).toEqual(success);
  expect(await answer(await handle(post(request)))).toEqual(success);
  expect(run).toHaveBeenCalledOnce();
  expect(lookup).toHaveBeenCalledOnce();
  expect(record).toHaveBeenCalledOnce();
});

test("a conflict at the destination during status lookup stays a conflict and never starts the action", async () => {
  const { handle, lookup, run, record } = setup();
  lookup.mockRejectedValueOnce(new Response(null, { status: 409 }));
  const conflict = await handle(post(check));
  expect(conflict.status).toBe(409);
  expect(await answer(conflict)).toEqual({ error: "key_conflict" });
  expect(await answer(await handle(post(request)))).toEqual(uncertainRun);
  expect(lookup).toHaveBeenCalledTimes(2);
  expect(run).not.toHaveBeenCalled();
  expect(record).not.toHaveBeenCalled();
});

test("only an explicit success with a JSON receipt may be recorded", async () => {
  const { handle, lookup, run, record } = setup();
  const inconclusive = { status: "unknown" as const, result: receipt };
  lookup.mockResolvedValueOnce(inconclusive).mockResolvedValueOnce({ status: "succeeded", result: Number.NaN });
  expect(await answer(await handle(post(check)))).toEqual(uncertainRun);
  expect(await answer(await handle(post(request)))).toEqual(uncertainRun);
  expect(record).not.toHaveBeenCalled();
  expect(run).not.toHaveBeenCalled();
});

test("an expired account before a first run allows a retry, but never unlocks an uncertain receipt", async () => {
  const account = vi.fn<NonNullable<Bindings["account"]>>(async () => null);
  const log = vi.fn<NonNullable<Bindings["log"]>>();
  const { handle, run, lookup } = setup({ account, log });
  account.mockRejectedValueOnce(new Response(null, { status: 401 }));
  expect((await handle(post(request))).status).toBe(401);
  expect(run).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledWith({ action: request.action, org: "o1", user: "u1", account: null, key: request.key, ok: false });
  run.mockRejectedValueOnce(new Response(null, { status: 503 }));
  expect((await handle(post(request))).status).toBe(503);
  account.mockRejectedValueOnce(new Response(null, { status: 401 }));
  expect((await handle(post(check))).status).toBe(401);
  expect(lookup).not.toHaveBeenCalled();
  expect(await answer(await handle(post(request)))).toEqual(uncertainRun);
  expect(lookup).toHaveBeenCalledOnce();
  expect(run).toHaveBeenCalledOnce();
});

test("diagnostics identify failed bindings and cannot turn a receipt into a second run", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const { handle, run, record, lookup } = setup({ log: () => { throw new Error("no sink"); } });
  run.mockRejectedValueOnce(new Error("lost answer"));
  lookup.mockRejectedValueOnce(new Error("unreachable")).mockResolvedValueOnce({ status: "succeeded", result: receipt });
  record.mockRejectedValueOnce(new Error("no database"));
  expect(await answer(await handle(post(request)))).toEqual(uncertainRun);
  expect(await answer(await handle(post(check)))).toEqual(uncertainRun);
  expect(await answer(await handle(post(check)))).toEqual(success);
  expect(await answer(await handle(post(request)))).toEqual(success);
  expect(run).toHaveBeenCalledOnce();
  expect(record).toHaveBeenCalledTimes(2);
  for (const stage of ["run", "reconcile", "record"]) expect(error).toHaveBeenCalledWith(expect.stringContaining(stage + " binding for create_event"));
  expect(error).toHaveBeenCalledWith(expect.stringContaining("log binding"));
});
