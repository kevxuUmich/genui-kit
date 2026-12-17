import { beforeEach, expect, test, vi } from "vitest";
import type { JsonObject, JsonValue } from "../../src/core";
import { createHandler, RunNotStartedError, type Ctx, type RecordEntry, type RunLogLine } from "../../src/server";
import { config } from "../fixtures/config";
import { gate } from "../schedule";
import { bindings, post } from "./request";

const fixedNow = new Date("2026-12-15T10:00:00Z");
const text = "email dana the q3 deck";
const dana = { id: "c-lee", label: "Dana Lee", detail: "dana.lee@company.example", value: "dana.lee@company.example" };
const email = { to: [dana], subject: "Q3", body: "Hi Dana" };
const key = "key-abcdefgh";
const run = (fields: JsonValue, runKey: string, action = "send_email") => post({ op: "run", action, fields, key: runKey, text, timeZone: "America/New_York" });
const json = async (response: Response) => (await response.json()) as unknown;

const runs = {
  send_email: vi.fn<(fields: JsonObject, ctx: Ctx) => Promise<JsonValue>>(async () => ({ id: "msg-1" })),
};
const record = vi.fn<(entry: RecordEntry, ctx: Ctx) => Promise<void>>(async () => {});
const log = vi.fn<(line: RunLogLine) => void>();

let handler: (request: Request) => Promise<Response>;
beforeEach(() => {
  vi.clearAllMocks();
  handler = createHandler(config, bindings({ run: runs, record, log, now: () => fixedNow, account: async () => ({ id: "acct-1", label: "you" }) }));
});

test("a double click runs once", async () => {
  const delayed = gate<JsonValue>();
  runs.send_email.mockImplementationOnce(delayed.wait);
  const first = handler(run(email, "key-12345678"));
  await delayed.started;
  const second = handler(run(email, "key-12345678"));
  expect((await handler(run({ ...email, subject: "Changed" }, "key-12345678"))).status).toBe(409);
  delayed.resolve({ id: "msg-1" });
  const [a, b] = await Promise.all([first, second]);
  expect(runs.send_email).toHaveBeenCalledTimes(1);
  expect(await json(a)).toEqual(await json(b));
  expect(await json(await handler(run(email, "key-12345678")))).toEqual({ ok: true, result: { id: "msg-1" } });
  expect(runs.send_email).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledOnce();
});

test("a run known not to have started forgets its key, so Confirm can try again", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  runs.send_email.mockRejectedValueOnce(new RunNotStartedError("smtp down"));
  expect(await json(await handler(run(email, key)))).toEqual({ ok: false, error: "The action did not run." });
  expect(await json(await handler(run(email, key)))).toEqual({ ok: true, result: { id: "msg-1" } });
  expect(runs.send_email).toHaveBeenCalledTimes(2);
  expect(log.mock.calls.map(([line]) => line.ok)).toEqual([false, true]);
  error.mockRestore();
});

test("a run that throws a Response returns it unchanged and forgets the key", async () => {
  runs.send_email.mockRejectedValueOnce(Response.redirect("https://app.example/login", 302));
  const response = await handler(run(email, key));
  expect(response.status).toBe(302);
  expect(response.headers.get("Location")).toBe("https://app.example/login");
  expect(await json(await handler(run(email, key)))).toEqual({ ok: true, result: { id: "msg-1" } });
});

test("fields are checked on the server whoever set them", async () => {
  expect((await handler(run({ ...email, subject: 3 }, key))).status).toBe(400);
  expect((await handler(run(email, key, "create_event"))).status).toBe(400);
  expect(runs.send_email).not.toHaveBeenCalled();
  expect((await handler(run(email, key))).status).toBe(200);
});

test("an action the person may not use is refused", async () => {
  const guarded = createHandler(config, bindings({ run: runs, allowed: async (action) => action !== "send_email" }));
  const response = await guarded(run(email, key));
  expect(response.status).toBe(403);
  expect(await json(response)).toEqual({ error: "forbidden" });
  expect(runs.send_email).not.toHaveBeenCalled();
});

test("record gets the message, the fields and the result, and log names the account", async () => {
  await handler(run(email, key));
  expect(record).toHaveBeenCalledWith(
    { action: "send_email", text, fields: email, result: { id: "msg-1" }, at: fixedNow.toISOString() },
    expect.anything(),
  );
  expect(log).toHaveBeenCalledWith({ org: "o1", user: "u1", action: "send_email", account: "acct-1", key, ok: true });
});

test("a record that fails is logged and the run still succeeds", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  record.mockRejectedValueOnce(new Error("db down"));
  expect(await json(await handler(run(email, key)))).toEqual({ ok: true, result: { id: "msg-1" } });
  expect(error).toHaveBeenCalledOnce();
  error.mockRestore();
});

test("the same key from another person is another run", async () => {
  await handler(run(email, key));
  await handler(post({ op: "run", action: "send_email", fields: email, key, text, timeZone: "America/New_York" }, { headers: { "X-User": "u2" } }));
  expect(runs.send_email).toHaveBeenCalledTimes(2);
});

test("one key describes exactly one action, text and set of fields, including during execution", async () => {
  const first = handler(run(email, key));
  const changed = handler(run({ ...email, subject: "Updated" }, key));
  expect((await first).status).toBe(200);
  expect((await changed).status).toBe(409);
  const same = { body: email.body, subject: email.subject, to: email.to };
  expect((await handler(run(same, key))).status).toBe(200);
  expect((await handler(run({ ...email, body: "Changed" }, key))).status).toBe(409);
  expect((await handler(post({ op: "run", action: "send_email", fields: email, key, text: "another email", timeZone: "America/New_York" }))).status).toBe(409);
  expect(runs.send_email).toHaveBeenCalledOnce();
});

test.each([408, 503])("a binding that throws HTTP %i might already have run", async (status) => {
  runs.send_email.mockRejectedValueOnce(new Response("unavailable", { status }));
  expect((await handler(run(email, key))).status).toBe(status);
  expect((await handler(run(email, key))).status).toBe(status);
  expect(runs.send_email).toHaveBeenCalledOnce();
});

test("the same key cannot replay an email receipt as a successful calendar event", async () => {
  const create = vi.fn(async () => "created");
  const handle = createHandler(config, bindings({ run: { ...runs, create_event: create } }));
  expect((await handle(run(email, key))).status).toBe(200);
  const conflict = await handle(run({ title: "Planning", start: "10:00", end: "11:00" }, key, "create_event"));
  expect(conflict.status).toBe(409);
  expect(await json(conflict)).toEqual({ error: "key_conflict" });
  expect(create).not.toHaveBeenCalled();
});

test("a pending run survives more completions than the receipt cache holds", async () => {
  let release = () => {};
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  let count = 0;
  const send = async (_fields: JsonObject, ctx: Ctx) => {
    if (ctx.key === key) {
      count += 1;
      await blocked;
    }
    return ctx.key;
  };
  const handle = createHandler(config, bindings({ run: { send_email: send }, rateLimit: async () => null }));
  const first = handle(run(email, key));
  for (let i = 0; i < 1001; i += 1) await handle(run(email, "another-" + String(i)));
  const retry = handle(run(email, key));
  release();
  const answers = await Promise.all([first, retry]);
  expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
  expect(count).toBe(1);
});
