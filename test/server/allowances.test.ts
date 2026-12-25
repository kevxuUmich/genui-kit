import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { JsonObject } from "../../src/core";
import { createHandler, RunNotStartedError, type Bindings } from "../../src/server";
import { post } from "./request";
import { ctxOf, draft, irreversible, money, now, order, setup, shop, socks } from "./shop";

const timeZone = "Asia/Tokyo";
const key = "key-00000001";
const json = async (response: Response) => (await response.json()) as unknown;

function route(extra: Partial<Bindings> = {}) {
  const made = setup(extra);
  const handle = createHandler(shop, made.bound);
  const send = (body: JsonObject, headers: Record<string, string> = {}) => handle(post({ timeZone, ...body }, { headers }));
  const grant = (allowance: unknown) => handle(post({ op: "grant", allowance, timeZone }));
  return { ...made, handle, send, grant };
}

let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => { error = vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

test("a granted limit is listed for that person, covers the agent, and is taken back", async () => {
  const { call, grant, send } = route();
  const granted = await json(await grant(draft)) as { allowance: typeof socks };
  expect(granted).toEqual({ allowance: { ...draft, id: expect.stringMatching(/^[\da-f-]{36}$/u) as string, grantedAt: now.toISOString() } });
  expect(await call("shop_reorder", order, key)).toMatchObject({ status: "ran", allowance: granted.allowance });
  expect(await json(await send({ op: "allowances" }))).toEqual({ allowances: [{ allowance: granted.allowance, used: { times: 1, amount: 17 } }] });
  expect(await json(await send({ op: "allowances" }, { "X-User": "u2" }))).toEqual({ allowances: [] });
  const revoke: JsonObject = { op: "revoke", id: granted.allowance.id };
  expect(await json(await send(revoke, { "X-User": "u2" }))).toEqual({ ok: true });
  expect(await call("shop_reorder", order, "key-00000002")).toMatchObject({ status: "ran" });
  expect(await json(await send(revoke))).toEqual({ ok: true });
  expect(await call("shop_reorder", order, "key-00000003")).toMatchObject({ status: "ask" });
});

test("granting the same thing again replaces the old limit, so the total a person set is the most an agent can spend", async () => {
  const { allowances, call, grant } = route();
  await grant(draft);
  expect(await call("shop_reorder", order, key)).toMatchObject({ status: "ran" });
  await grant({ ...draft, money: { currency: "USD", each: 20, total: 20 }, times: 3 });
  expect(await allowances.list(ctxOf())).toMatchObject([{ allowance: { money: { total: 20 }, times: 3 }, used: { times: 0, amount: 0 } }]);
  expect(await call("shop_reorder", order, "key-00000002")).toMatchObject({ status: "ran" });
  expect(await call("shop_reorder", order, "key-00000003")).toMatchObject({ status: "ask", reasons: [{ kind: "over_limit", by: "total" }, money(17), irreversible] });
});

test("a limit for another item, or for other people, stays beside the first", async () => {
  const { allowances, grant } = route();
  const [dana, sam] = [{ id: "dana", label: "Dana" }, { id: "sam", label: "Sam" }];
  for (const allowance of [draft, { ...draft, item: { id: "sku-2", label: "Lamp" } }, { ...draft, item: null }, { ...draft, to: [dana] }, { ...draft, to: [dana, sam] }]) await grant(allowance);
  expect(await allowances.list(ctxOf())).toHaveLength(5);
  await grant({ ...draft, to: [sam, dana], times: 2 });
  const list = await allowances.list(ctxOf());
  expect([list.length, list.at(-1)?.allowance.times]).toEqual([5, 2]);
});

test("if the old limit cannot be taken back, the new one is not granted", async () => {
  const store = setup().allowances;
  await store.save(socks, ctxOf());
  const { grant } = route({ allowances: { ...store, remove: () => Promise.reject(new Error("db down")) } });
  expect((await grant({ ...draft, times: 2 })).status).toBe(500);
  expect(await store.list(ctxOf())).toMatchObject([{ allowance: socks }]);
});

const bad: [string, unknown][] = [
  ["its own id", { ...draft, id: "a-1" }],
  ["its own grant time", { ...draft, grantedAt: now.toISOString() }],
  ["an unknown action", { ...draft, action: "launch" }],
  ["an action that always asks", { ...draft, action: "trade" }],
  ["an action the app has not described", { ...draft, action: "note" }],
  ["no count", { ...draft, times: undefined }],
  ["an endless count", { ...draft, times: 1e9 }],
  ["a total below each", { ...draft, money: { currency: "USD", each: 20, total: 10 } }],
  ["no money key", { ...draft, money: undefined }],
  ["an unknown key in a party", { ...draft, item: { id: "sku-1", label: "Socks", any: true } }],
];

test.each(bad)("a grant with %s is a bad request", async (_name, allowance) => {
  const { allowances, grant } = route();
  const response = await grant(allowance);
  expect([response.status, await json(response)]).toEqual([400, { error: "bad_request" }]);
  expect(await allowances.list(ctxOf())).toEqual([]);
});

test("a grant from another origin, or with no session, saves nothing", async () => {
  const save = vi.fn(async () => {});
  const { allowances, bound } = setup();
  const store = { ...allowances, save };
  const body = { op: "grant", allowance: draft, timeZone };
  expect((await createHandler(shop, { ...bound, allowances: store })(post(body, { origin: "https://evil.example" }))).status).toBe(403);
  expect((await createHandler(shop, { ...bound, allowances: store, identify: () => null })(post(body))).status).toBe(401);
  expect(save).not.toHaveBeenCalled();
});

test("without a store or an undo binding, the ops are unsupported, as generate is", async () => {
  const { bound } = setup();
  delete bound.allowances;
  const handle = createHandler(shop, bound);
  const bodies = [{ op: "allowances" }, { op: "grant", allowance: draft }, { op: "revoke", id: "a-1" }, { op: "undo", action: "reorder", key }];
  for (const body of bodies) {
    const response = await handle(post({ ...body, timeZone }));
    expect([response.status, await json(response)], body.op).toEqual([501, { error: "unsupported" }]);
  }
});

test("a store that breaks during a grant is a server error, never a granted limit", async () => {
  const { allowances } = setup();
  const { grant } = route({ allowances: { ...allowances, save: () => Promise.reject(new Error("db down")) } });
  const response = await grant(draft);
  expect([response.status, await json(response)]).toEqual([500, { error: "server" }]);
});

test("undo reaches its binding with the request's key, and leaves a limit's count alone", async () => {
  const { allowances, send, undo } = route();
  await allowances.save(socks, ctxOf());
  await allowances.reserve({ allowance: socks, key, amount: 17, at: now.toISOString() }, ctxOf());
  expect(await json(await send({ op: "undo", action: "hold", key }))).toEqual({ ok: true });
  expect(undo).toHaveBeenCalledExactlyOnceWith(key, expect.objectContaining({ org: "o1", user: "u1", key, timeZone }));
  expect((await allowances.list(ctxOf()))[0]?.used).toEqual({ times: 1, amount: 17 });
});

test("an undo that throws says so without the message, and one the person may not make is refused", async () => {
  const { send, undo } = route();
  undo.mockRejectedValueOnce(new Error("secret row 42"));
  const response = await send({ op: "undo", action: "hold", key });
  expect([response.status, await json(response)]).toEqual([200, { ok: false, error: "The undo may not have finished. Check before you try again." }]);
  expect(error).toHaveBeenCalledExactlyOnceWith("genui-kit: the undo binding for hold failed with Error: secret row 42");
  undo.mockRejectedValueOnce(Response.redirect("https://app.example/login", 302));
  expect((await send({ op: "undo", action: "hold", key })).status).toBe(302);
  const refused = route({ allowed: async () => false });
  expect((await refused.send({ op: "undo", action: "hold", key })).status).toBe(403);
  expect(refused.undo).not.toHaveBeenCalled();
});

const run = (action: string, fields: JsonObject, more: JsonObject = {}): JsonObject => ({ op: "run", action, fields, key, text: "hi", ...more });
const asks = (...reasons: unknown[]) => ({ ok: false, mayHaveRun: false, error: "This action needs a person to confirm it.", reasons });

test("an unconfirmed run goes ahead only when it is private and reversible, whatever limits exist", async () => {
  const { allowances, hold, reorder, send, used } = route();
  await allowances.save(socks, ctxOf());
  expect(await json(await send(run("reorder", order, { auto: true })))).toEqual(asks(money(17), irreversible));
  expect(reorder).not.toHaveBeenCalled();
  expect(await json(await send(run("reorder", order)))).toEqual({ ok: true, result: { id: "order-1" } });
  expect(await used()).toEqual([{ times: 0, amount: 0 }]);
  expect(await json(await send(run("hold", { title: "Focus" }, { key: "key-00000002", auto: true })))).toEqual({ ok: true, result: { id: "hold-1" } });
  expect(hold).toHaveBeenCalledOnce();
});

test("a confirmed run that did not start leaves a limit's count alone", async () => {
  const { allowances, call, reorder, send, used } = route();
  await allowances.save(socks, ctxOf());
  await call("shop_reorder", order, key);
  reorder.mockRejectedValueOnce(new RunNotStartedError("shop closed"));
  expect(await json(await send(run("reorder", order)))).toEqual({ ok: false, error: "The action did not run." });
  expect(await used()).toEqual([{ times: 1, amount: 17 }]);
});

test("an unconfirmed run asks when the effects binding finds money or breaks", async () => {
  const effects = vi.fn(async () => ({ money: { amount: 9, currency: "USD" } }));
  const { hold, send } = route({ effects: { hold: effects } });
  const auto = run("hold", { title: "Focus" }, { auto: true });
  expect(await json(await send(auto))).toEqual(asks(money(9)));
  effects.mockRejectedValueOnce(new Error("down"));
  expect(await json(await send(auto))).toEqual(asks({ kind: "undescribed" }));
  expect(hold).not.toHaveBeenCalled();
});

test("auto with checkOnly is still a status check", async () => {
  const { hold, send } = route();
  const check = run("hold", { title: "Focus" }, { auto: true, checkOnly: true });
  expect(await json(await send(check))).toMatchObject({ ok: false, mayHaveRun: true });
  expect(hold).not.toHaveBeenCalled();
  await send(run("hold", { title: "Focus" }, { key: "key-00000002", auto: true }));
  expect(await json(await send({ ...check, key: "key-00000002" }))).toEqual({ ok: true, result: { id: "hold-1" } });
  expect(hold).toHaveBeenCalledOnce();
});
