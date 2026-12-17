import { beforeEach, expect, test, vi } from "vitest";
import type { Account, JsonValue } from "../../src/core";
import { createHandler, type Ctx } from "../../src/server";
import { config } from "../fixtures/config";
import { bindings, post } from "./request";

const you: Account = { id: "acct-1", label: "you@company.example" };
const week = { week: "2026-12-14", guests: ["c-sam"] };
const contexts = { create_event: vi.fn<(query: JsonValue, ctx: Ctx) => Promise<JsonValue>>(async () => ({ busy: [] })) };
const context = (action: string, query: JsonValue) => post({ op: "context", action, query, timeZone: "America/New_York" });
const json = async (response: Response) => (await response.json()) as unknown;

let handler: (request: Request) => Promise<Response>;
beforeEach(() => {
  vi.clearAllMocks();
  handler = createHandler(config, bindings({ context: contexts, account: async () => you }));
});

test("context is asked only for a query, memoised per person, with the account beside it", async () => {
  expect(await json(await handler(context("create_event", null)))).toEqual({ context: null, account: you });
  expect(contexts.create_event).not.toHaveBeenCalled();
  expect(await json(await handler(context("create_event", week)))).toEqual({ context: { busy: [] }, account: you });
  await handler(context("create_event", week));
  expect(contexts.create_event).toHaveBeenCalledTimes(1);
  await handler(post({ op: "context", action: "create_event", query: week, timeZone: "America/New_York" }, { headers: { "X-User": "u2" } }));
  expect(contexts.create_event).toHaveBeenCalledTimes(2);
});

test("a context binding that throws answers without context and is asked again next time", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  contexts.create_event.mockRejectedValueOnce(new Error("calendar down"));
  expect(await json(await handler(context("create_event", week)))).toEqual({ context: null, account: you });
  expect(await json(await handler(context("create_event", week)))).toEqual({ context: { busy: [] }, account: you });
  expect(contexts.create_event).toHaveBeenCalledTimes(2);
  expect(error).toHaveBeenCalledOnce();
  expect(JSON.stringify(error.mock.calls)).not.toContain("2026-12-14");
  error.mockRestore();
});

test("an action without a context binding has no context, and no account binding means no account", async () => {
  const plain = createHandler(config, bindings());
  expect(await json(await plain(context("send_email", { thread: "t1" })))).toEqual({ context: null, account: null });
});
