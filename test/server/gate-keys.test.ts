import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { uncertainRun, type JsonValue } from "../../src/core";
import { createGate, RunNotStartedError, type Bindings, type Reconciliation } from "../../src/server";
import { gate } from "../schedule";
import { ctxOf, irreversible, money, now, order, setup, shop, socks } from "./shop";

const key = "key-00000001";
const didNotRun = { status: "failed", action: "reorder", key, error: "The action did not run.", mayHaveRun: false };
const mayHaveRun = { status: "failed", action: "reorder", key, error: uncertainRun.error, mayHaveRun: true };
const ran = { status: "ran", action: "reorder", key, result: { id: "order-1" }, allowance: socks, undo: false };
const once = [{ times: 1, amount: 17 }];
const none = [{ times: 0, amount: 0 }];

async function granted(extra: Partial<Bindings> = {}) {
  const made = setup(extra);
  await made.allowances.save(socks, ctxOf());
  return made;
}

let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => { error = vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

test("two calls racing for the last of a total: one runs and the other asks", async () => {
  const { allowances, call, reorder, used } = setup();
  const last = { ...socks, money: { currency: "USD", each: 20, total: 20 } };
  await allowances.save(last, ctxOf());
  const delayed = gate<JsonValue>();
  reorder.mockImplementationOnce(delayed.wait);
  const both = Promise.all([call("shop_reorder", order, key), call("shop_reorder", order, "key-00000002")]);
  await delayed.started;
  delayed.resolve({ id: "order-1" });
  const answers = await both;
  expect(answers.map(({ status }) => status).sort()).toEqual(["ask", "ran"]);
  expect(answers).toContainEqual({ status: "ask", action: "reorder", reasons: [{ kind: "over_limit", by: "total", allowance: last }, money(17), irreversible] });
  expect(reorder).toHaveBeenCalledOnce();
  expect(await used()).toEqual(once);
});

test("however many calls arrive at once, the total holds", async () => {
  const { call, reorder, used } = await granted();
  const answers = await Promise.all(Array.from({ length: 25 }, (_, i) => call("shop_reorder", order, `key-${String(i).padStart(8, "0")}`)));
  expect(answers.filter(({ status }) => status === "ran")).toHaveLength(3);
  expect(reorder).toHaveBeenCalledTimes(3);
  expect(await used()).toEqual([{ times: 3, amount: 51 }]);
});

test("one key sent twice at once runs once and counts once", async () => {
  const { call, reorder, used } = await granted();
  expect(await Promise.all([call("shop_reorder", order, key), call("shop_reorder", order, key)])).toEqual([ran, ran]);
  expect(reorder).toHaveBeenCalledOnce();
  expect(await used()).toEqual(once);
});

test("a retry after success returns the first receipt, even once the limit is gone and the price has risen", async () => {
  const effects = vi.fn(async () => ({ money: { amount: 17, currency: "USD" }, item: { id: "sku-1", label: "Crew socks" } }));
  const { allowances, call, reorder, used } = await granted({ effects: { reorder: effects } });
  expect(await call("shop_reorder", order, key)).toEqual(ran);
  expect(await call("shop_reorder", order, key)).toEqual(ran);
  expect(await used()).toEqual(once);
  effects.mockResolvedValue({ money: { amount: 900, currency: "USD" }, item: { id: "sku-1", label: "Crew socks" } });
  await allowances.remove(socks.id, ctxOf());
  expect(await call("shop_reorder", order, key)).toEqual(ran);
  expect(reorder).toHaveBeenCalledOnce();
});

test("an uncertain run stays counted, and its retry only checks the destination", async () => {
  const lookup = vi.fn<() => Promise<Reconciliation>>(async () => ({ status: "unknown" }));
  const { call, reorder, used } = await granted({ reconcile: { reorder: lookup } });
  reorder.mockRejectedValueOnce(new Error("socket closed"));
  expect(await call("shop_reorder", order, key)).toEqual(mayHaveRun);
  expect(await call("shop_reorder", order, key)).toEqual(mayHaveRun);
  expect(await used()).toEqual(once);
  lookup.mockResolvedValue({ status: "succeeded", result: { id: "order-1" } });
  expect(await call("shop_reorder", order, key)).toEqual(ran);
  expect(reorder).toHaveBeenCalledOnce();
  expect(await used()).toEqual(once);
});

test("an uncertain run with no lookup never runs again", async () => {
  const { call, reorder, used } = await granted();
  reorder.mockRejectedValueOnce(new Response(null, { status: 503 }));
  for (let i = 0; i < 3; i += 1) expect(await call("shop_reorder", order, key)).toEqual(mayHaveRun);
  expect(reorder).toHaveBeenCalledOnce();
  expect(await used()).toEqual(once);
});

test("a run the destination says never happened gives its use back, and the next try is judged again", async () => {
  const lookup = async (): Promise<Reconciliation> => ({ status: "not_run" });
  const { allowances, call, reorder, used } = await granted({ reconcile: { reorder: lookup } });
  reorder.mockRejectedValueOnce(new Error("socket closed"));
  expect(await call("shop_reorder", order, key)).toEqual(mayHaveRun);
  expect(await call("shop_reorder", order, key)).toEqual(didNotRun);
  expect(await used()).toEqual(none);
  await allowances.remove(socks.id, ctxOf());
  expect(await call("shop_reorder", order, key)).toMatchObject({ status: "ask" });
  expect(reorder).toHaveBeenCalledOnce();
});

test.each([
  ["throws RunNotStartedError", new RunNotStartedError("shop closed")],
  ["throws HTTP 403", new Response(null, { status: 403 })],
])("a run that %s gives its use back and may be tried again", async (_name, thrown) => {
  const { call, reorder, used } = await granted();
  reorder.mockRejectedValueOnce(thrown);
  expect(await call("shop_reorder", order, key)).toEqual(didNotRun);
  expect(await used()).toEqual(none);
  expect(await call("shop_reorder", order, key)).toEqual(ran);
  expect(await used()).toEqual(once);
});

test("a retry that arrives while a failed run gives its use back is still counted", async () => {
  const { allowances, call, reorder, used } = await granted();
  const releasing = gate<undefined>();
  const release = allowances.release.bind(allowances);
  allowances.release = async (id, ctx) => {
    await releasing.wait();
    await release(id, ctx);
  };
  reorder.mockRejectedValueOnce(new RunNotStartedError("shop closed"));
  const first = call("shop_reorder", order, key);
  await releasing.started;
  const second = call("shop_reorder", order, key);
  releasing.resolve(undefined);
  expect(await Promise.all([first, second])).toEqual([didNotRun, didNotRun]);
  expect(await call("shop_reorder", order, key)).toEqual(ran);
  expect(await used()).toEqual(once);
});

test("a use that cannot be given back stays counted and the answer still arrives", async () => {
  const { allowances, call, reorder, used } = await granted();
  allowances.release = () => Promise.reject(new Error("db down"));
  reorder.mockRejectedValueOnce(new RunNotStartedError("shop closed"));
  expect(await call("shop_reorder", order, key)).toEqual(didNotRun);
  expect(error).toHaveBeenCalledExactlyOnceWith("genui-kit: the allowances binding failed with Error: db down");
  expect(await used()).toEqual(once);
});

test("a key already used for one call cannot carry another", async () => {
  const { call, reorder, used } = await granted();
  await call("shop_reorder", order, key);
  expect(await call("shop_reorder", { ...order, price: 1 }, key)).toEqual(mayHaveRun);
  expect(reorder).toHaveBeenCalledOnce();
  expect(await used()).toEqual(once);
});

test("a retry on another server counts once", async () => {
  const { bound, call, used } = await granted();
  await call("shop_reorder", order, key);
  const second = createGate(shop, bound);
  const request = new Request("https://app.example");
  expect(await second({ tool: "shop_reorder", args: order, key, who: { org: "o1", user: "u1" }, request, timeZone: "UTC" })).toEqual(ran);
  expect(await used()).toEqual(once);
});

test("a gate run is recorded and logged once, as a confirmed run is", async () => {
  const record = vi.fn<NonNullable<Bindings["record"]>>(async () => {});
  const log = vi.fn<NonNullable<Bindings["log"]>>();
  const { call } = await granted({ record, log, account: async () => ({ id: "acct-1", label: "you" }) });
  await call("stocks_trade", { title: "x" }, "key-00000009");
  expect(log).not.toHaveBeenCalled();
  await call("shop_reorder", order, key);
  await call("shop_reorder", order, key);
  expect(record).toHaveBeenCalledExactlyOnceWith({ action: "reorder", text: "", fields: order, result: { id: "order-1" }, at: now.toISOString() }, expect.anything());
  expect(log).toHaveBeenCalledExactlyOnceWith({ org: "o1", user: "u1", action: "reorder", account: "acct-1", key, ok: true });
});
