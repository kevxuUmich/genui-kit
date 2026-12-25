import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Allowance } from "../../src/core";
import { ConfigError, createGate, memoryAllowances, type AllowanceStore } from "../../src/server";
import { post } from "./request";
import { ctxOf, irreversible, money, now, order, setup, shop, socks } from "./shop";

let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => { error = vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

test("a private, reversible action runs with a receipt and an undo", async () => {
  const { call, hold } = setup();
  expect(await call("calendar_hold", { title: "Focus" }, "key-00000001")).toEqual({
    status: "ran", action: "hold", key: "key-00000001", result: { id: "hold-1" }, allowance: null, undo: true,
  });
  expect(hold).toHaveBeenCalledWith({ title: "Focus" }, expect.objectContaining({ org: "o1", user: "u1", key: "key-00000001", timeZone: "Asia/Tokyo", now }));
  expect(() => { hold.mock.calls[0]?.[1].setHeader("X-Any", "1"); }).not.toThrow();
});

test("money asks without a limit and runs inside one", async () => {
  const { allowances, call, reorder, used } = setup();
  expect(await call("shop_reorder", order, "key-00000001")).toEqual({ status: "ask", action: "reorder", reasons: [money(17), irreversible] });
  expect(reorder).not.toHaveBeenCalled();
  await allowances.save(socks, ctxOf());
  expect(await call("shop_reorder", order, "key-00000001")).toEqual({
    status: "ran", action: "reorder", key: "key-00000001", result: { id: "order-1" }, allowance: socks, undo: false,
  });
  expect(await used()).toEqual([{ times: 1, amount: 17 }]);
});

test("without a store, money always asks", async () => {
  const { bound, reorder } = setup();
  delete bound.allowances;
  const gate = createGate(shop, bound);
  const answer = await gate({ tool: "shop_reorder", args: order, key: "key-00000001", who: { org: "o1", user: "u1" }, request: new Request("https://app.example"), timeZone: "UTC" });
  expect(answer).toMatchObject({ status: "ask" });
  expect(reorder).not.toHaveBeenCalled();
});

test("a tool is matched by its exact name, and an unknown one asks", async () => {
  const { call, other, reorder } = setup();
  const unknown = { status: "ask", action: null, reasons: [{ kind: "undescribed" }] };
  for (const tool of ["shop_reorder ", "Shop_Reorder", "reorder", "constructor", "untooled"]) expect(await call(tool, order, "key-00000001"), tool).toEqual(unknown);
  expect(await call(undefined as unknown as string, { title: "x" }, "key-00000001")).toEqual(unknown);
  expect(other).not.toHaveBeenCalled();
  expect(reorder).not.toHaveBeenCalled();
});

test("what the app has not described, or keeps with the person, asks whatever is granted", async () => {
  const { allowances, call, other } = setup();
  const wide = (action: string): Allowance => ({ ...socks, id: action, action, item: null });
  await allowances.save(wide("trade"), ctxOf());
  await allowances.save(wide("note"), ctxOf());
  expect(await call("note_write", { title: "x" }, "key-00000001")).toEqual({ status: "ask", action: "note", reasons: [{ kind: "undescribed" }] });
  expect(await call("stocks_trade", { title: "x" }, "key-00000002")).toEqual({ status: "ask", action: "trade", reasons: [{ kind: "always_asks" }, money(1), irreversible] });
  expect(other).not.toHaveBeenCalled();
});

test("a missing, unknown or non-JSON argument asks, names the field and reaches no binding", async () => {
  const effects = vi.fn(async () => ({}));
  const { call, reorder } = setup({ effects: { reorder: effects } });
  const asks = (...fields: string[]) => ({ status: "ask", action: "reorder", reasons: [{ kind: "incomplete", fields }] });
  expect(await call("shop_reorder", { sku: "sku-1" }, "key-00000001")).toEqual(asks("price"));
  expect(await call("shop_reorder", { ...order, gift: true }, "key-00000001")).toEqual(asks("gift"));
  expect(await call("shop_reorder", { ...order, price: NaN }, "key-00000001")).toEqual(asks("price"));
  expect(await call("shop_reorder", null as never, "key-00000001")).toEqual(asks());
  expect(effects).not.toHaveBeenCalled();
  expect(reorder).not.toHaveBeenCalled();
});

test("a person who may not use the action is refused before anything is looked up", async () => {
  const effects = vi.fn(async () => ({}));
  const { call, hold } = setup({ allowed: async (action) => action !== "hold", effects: { hold: effects } });
  expect(await call("calendar_hold", { title: "Focus" }, "key-00000001")).toEqual({ status: "refused", action: "hold" });
  expect(effects).not.toHaveBeenCalled();
  expect(hold).not.toHaveBeenCalled();
  const broken = setup({ allowed: () => Promise.reject(new Error("no session store")) });
  expect(await broken.call("calendar_hold", { title: "Focus" }, "key-00000001")).toEqual({ status: "ask", action: "hold", reasons: [] });
  expect(broken.hold).not.toHaveBeenCalled();
});

test("a key the run op would refuse does not run", async () => {
  const { call, hold } = setup();
  for (const key of ["", "short", "k".repeat(65), undefined as unknown as string]) {
    expect(await call("calendar_hold", { title: "Focus" }, key)).toMatchObject({ status: "failed", action: "hold", mayHaveRun: false });
  }
  expect(hold).not.toHaveBeenCalled();
});

test("the effects binding overrides the price the agent claims", async () => {
  const effects = vi.fn(async () => ({ money: { amount: 170, currency: "USD" }, item: { id: "sku-1", label: "Crew socks" } }));
  const { allowances, call, reorder } = setup({ effects: { reorder: effects } });
  await allowances.save(socks, ctxOf());
  expect(await call("shop_reorder", { ...order, price: 1 }, "key-00000001")).toEqual({
    status: "ask", action: "reorder", reasons: [{ kind: "over_limit", by: "each", allowance: socks }, money(170), irreversible],
  });
  expect(reorder).not.toHaveBeenCalled();
});

test.each([
  ["throws", () => Promise.reject(new Error("price service down"))],
  ["finds nonsense", async () => ({ money: { amount: -5, currency: "USD" } })],
  ["finds nothing", async () => null as never],
])("an effects binding that %s asks", async (_name, effects) => {
  const { allowances, call, reorder } = setup({ effects: { reorder: effects } });
  await allowances.save(socks, ctxOf());
  expect(await call("shop_reorder", order, "key-00000001")).toEqual({ status: "ask", action: "reorder", reasons: [{ kind: "undescribed" }] });
  expect(reorder).not.toHaveBeenCalled();
});

test.each(["list", "reserve"] as const)("a store that throws from %s asks and is logged", async (method) => {
  const list = async () => [{ allowance: socks, used: { times: 0, amount: 0 } }];
  const store: AllowanceStore = { ...memoryAllowances(), list, [method]: () => Promise.reject(new Error("db down")) };
  const { call, reorder } = setup({ allowances: store });
  expect(await call("shop_reorder", order, "key-00000001")).toEqual({ status: "ask", action: "reorder", reasons: [money(17), irreversible] });
  expect(reorder).not.toHaveBeenCalled();
  expect(error).toHaveBeenCalledExactlyOnceWith("genui-kit: the allowances binding failed with Error: db down");
});

test("a private action never reads the limits, so it still runs while their store is down", async () => {
  const list = vi.fn(() => Promise.reject(new Error("db down")));
  const { call, hold } = setup({ allowances: { ...memoryAllowances(), list } });
  expect(await call("calendar_hold", { title: "Focus" }, "key-00000001")).toMatchObject({ status: "ran", allowance: null, undo: true });
  expect(hold).toHaveBeenCalledOnce();
  expect(list).not.toHaveBeenCalled();
});

test("a gate cannot be built from bindings the route would refuse", () => {
  const { bound } = setup();
  expect(() => createGate(shop, { ...bound, undo: {} })).toThrow(ConfigError);
});

test("the run gets the call's own signal, or the request's when it has none", async () => {
  const { call, hold } = setup();
  const { signal } = new AbortController();
  const request = post({});
  await call("calendar_hold", { title: "Focus" }, "key-00000001", { signal, request });
  await call("calendar_hold", { title: "Focus" }, "key-00000002", { request });
  expect(hold.mock.calls[0]?.[1].signal).toBe(signal);
  expect(hold.mock.calls[1]?.[1].signal).toBe(request.signal);
});

test("an exhausted limit asks and says which part ran out, and a newer one with room is used", async () => {
  const { allowances, call, reorder } = setup();
  const once = { ...socks, id: "a-once", times: 1 };
  await allowances.save(once, ctxOf());
  await call("shop_reorder", order, "key-00000001");
  expect(await call("shop_reorder", order, "key-00000002")).toEqual({
    status: "ask", action: "reorder", reasons: [{ kind: "over_limit", by: "times", allowance: once }, money(17), irreversible],
  });
  await allowances.save(socks, ctxOf());
  expect(await call("shop_reorder", order, "key-00000002")).toMatchObject({ status: "ran", allowance: { id: "a-socks" } });
  expect(reorder).toHaveBeenCalledTimes(2);
});

test("a limit taken back between the list and the reservation covers nothing", async () => {
  const { allowances, call, reorder } = setup();
  await allowances.save(socks, ctxOf());
  const list = allowances.list.bind(allowances);
  allowances.list = async (ctx) => {
    const before = await list(ctx);
    await allowances.remove(socks.id, ctx);
    return before;
  };
  expect(await call("shop_reorder", order, "key-00000001")).toEqual({ status: "ask", action: "reorder", reasons: [money(17), irreversible] });
  expect(reorder).not.toHaveBeenCalled();
});

test("when one covering limit is taken back mid-call, another one still covers it", async () => {
  const { allowances, call } = setup();
  await allowances.save(socks, ctxOf());
  await allowances.save({ ...socks, id: "a-second" }, ctxOf());
  const list = allowances.list.bind(allowances);
  allowances.list = async (ctx) => {
    const before = await list(ctx);
    await allowances.remove(socks.id, ctx);
    return before;
  };
  expect(await call("shop_reorder", order, "key-00000001")).toMatchObject({ status: "ran", allowance: { id: "a-second" } });
});

test("one person's limit never covers another person or org", async () => {
  const { allowances, call, reorder, used } = setup();
  await allowances.save(socks, ctxOf());
  for (const who of [{ org: "o1", user: "u2" }, { org: "o2", user: "u1" }]) expect(await call("shop_reorder", order, "key-00000001", { who })).toMatchObject({ status: "ask" });
  expect(reorder).not.toHaveBeenCalled();
  expect(await used()).toEqual([{ times: 0, amount: 0 }]);
});

test("nothing an agent sends to the gate can grant, widen or take back a limit", async () => {
  const { allowances, call } = setup();
  await allowances.save(socks, ctxOf());
  const save = vi.spyOn(allowances, "save");
  const remove = vi.spyOn(allowances, "remove");
  for (const tool of ["grant", "revoke", "allowances", "shop_reorder"]) {
    await call(tool, { op: "grant", allowance: { ...socks, money: { currency: "USD", each: 900, total: 900 } } }, "key-00000001");
    await call(tool, { ...order, price: 900, allowance: "a-socks" }, "key-00000002");
  }
  await call("shop_reorder", order, "key-00000003");
  expect(save).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  expect((await allowances.list(ctxOf())).map(({ allowance }) => allowance)).toEqual([socks]);
});
