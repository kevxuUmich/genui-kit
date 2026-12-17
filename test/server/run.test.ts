import { beforeEach, expect, test, vi } from "vitest";
import type { JsonObject, JsonValue } from "../../src/core";
import { createHandler, type Ctx, type RecordEntry, type RunLogLine } from "../../src/server";
import { config } from "../fixtures/config";
import { bindings, post } from "./request";

const fixedNow = new Date("2026-12-15T10:00:00Z");
const text = "email dana the q3 deck";
const dana = { id: "c-lee", label: "Dana Lee", detail: "dana.lee@company.example", value: "dana.lee@company.example" };
const email = { to: [dana], subject: "Q3", body: "Hi Dana" };
const key = "key-abcdefgh";
const run = (fields: JsonValue, runKey: string, action = "send_email") => post({ op: "run", action, fields, key: runKey, text, timeZone: "America/New_York" });
const json = async (response: Response) => (await response.json()) as unknown;

const runs = {
  send_email: vi.fn<(fields: JsonObject, ctx: Ctx) => Promise<JsonValue>>(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    return { id: "msg-1" };
  }),
};
const record = vi.fn<(entry: RecordEntry, ctx: Ctx) => Promise<void>>(async () => {});
const log = vi.fn<(line: RunLogLine) => void>();

let handler: (request: Request) => Promise<Response>;
beforeEach(() => {
  vi.clearAllMocks();
  handler = createHandler(config, bindings({ run: runs, record, log, now: () => fixedNow, account: async () => ({ id: "acct-1", label: "you" }) }));
});

test("a double click runs once", async () => {
  const [a, b] = await Promise.all([handler(run(email, "key-12345678")), handler(run(email, "key-12345678"))]);
  expect(runs.send_email).toHaveBeenCalledTimes(1);
  expect(await json(a)).toEqual(await json(b));
  expect(await json(await handler(run(email, "key-12345678")))).toEqual({ ok: true, result: { id: "msg-1" } });
  expect(runs.send_email).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledOnce();
});

test("a failed run forgets its key, so Confirm can try again", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  runs.send_email.mockRejectedValueOnce(new Error("smtp down"));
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
