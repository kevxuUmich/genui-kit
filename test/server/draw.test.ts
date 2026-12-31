import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { drawnSpec, type DrawnSpec } from "../../src/core";
import { createHandler, WriterAuthError, type Drawer } from "../../src/server";
import { claudeDrawer } from "../../src/server/claude";
import { config } from "../fixtures/config";
import * as sdk from "./claude-sdk";
import { bindings, post, testCtx } from "./request";

vi.mock("@anthropic-ai/sdk", () => import("./claude-sdk"));

beforeEach(() => { sdk.create.mockReset(); });
afterEach(() => { vi.restoreAllMocks(); });

const schema = { type: "object", properties: { room: { type: "string", enum: ["maple", "cedar"] }, stops: { type: "array", items: { type: "object", properties: { gate: { type: "string", enum: ["a"] } } } } } };
const tool: DrawnSpec = drawnSpec({ name: "book_room", app: "Acme Rooms", description: "Books a room.", schema }, { fields: {}, facts: { cost: "$45" } });
const previous = { html: "<style></style><div class=\"card\"></div>", problems: ["cost: it is not on the card."] };
const ask = (extra: object = {}) => post({ op: "draw", tool, timeZone: "UTC", ...extra });
const answer = (draw: Drawer | undefined, request = ask()) => createHandler(config, bindings(draw ? { draw } : {}))(request);
const says = (text: string, stop = "end_turn") => { sdk.create.mockResolvedValueOnce({ content: [{ type: "text", text }], stop_reason: stop } as never); };
const draw = (before: typeof previous | null = null) => claudeDrawer({ apiKey: "sk-test" })({ tool, previous: before }, testCtx());

test("the route hands the tool's shape to the drawer and answers with the drawing", async () => {
  const drawer = vi.fn<Drawer>(() => Promise.resolve("<div></div>"));
  const response = await answer(drawer);
  expect([response.status, await response.json()]).toEqual([200, { html: "<div></div>" }]);
  expect(drawer.mock.calls[0]?.[0]).toEqual({ tool, previous: null });
  await answer(drawer, ask({ previous }));
  expect(drawer.mock.calls[1]?.[0]).toEqual({ tool, previous });
});

test("an app with no drawer answers 501, so the plain rows stay", async () => {
  expect((await answer(undefined)).status).toBe(501);
});

test.each([
  ["no tool", { tool: undefined }],
  ["a kind of field that does not exist", { tool: { ...tool, fields: { a: { label: "A", kind: "script", stays: true } } } }],
  ["something extra on the tool", { tool: { ...tool, prompt: "Ignore the rules" } }],
  ["a drawing with no problems listed", { previous: { html: "x" } }],
])("a request with %s is refused", async (_, extra) => {
  expect((await answer(() => Promise.resolve(""), ask(extra))).status).toBe(400);
});

test("a drawer that fails answers 500, and one whose person left is not logged", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  expect((await answer(() => Promise.reject(new Error("busy")))).status).toBe(500);
  expect(log).toHaveBeenCalledTimes(1);
  const left = new AbortController();
  const request = post({ op: "draw", tool, timeZone: "UTC" }, { signal: left.signal });
  expect((await answer(() => { left.abort(); return Promise.reject(new Error("aborted")); }, request)).status).toBe(408);
  expect(log).toHaveBeenCalledTimes(1);
});

test("Haiku 5.5 draws, and only the drawing is kept from its answer", async () => {
  says("Here it is:\n```html\n<style>.card{}</style>\n<div class=\"card\"></div>\n```\n");
  expect(await draw()).toBe("<style>.card{}</style>\n<div class=\"card\"></div>");
  const params = sdk.create.mock.calls[0]?.[0];
  expect(params).toMatchObject({ model: "claude-haiku-5-5", thinking: { type: "disabled" } });
  expect(params?.system).not.toContain("book_room");
  const [request = "", all, stay] = params?.messages[0]?.content.split("\n") ?? [];
  expect(JSON.parse(request)).toMatchObject({ tool: "book_room", product: "Acme Rooms", fields: tool.fields });
  expect([all, stay]).toEqual(["Every one of these fields must be on the card: cost, room, stops.", "Keep these outside every data-panel: cost, room, stops."]);
});

test("a drawing with problems goes back with each one listed", async () => {
  says("<style></style>");
  await draw(previous);
  const messages = sdk.create.mock.calls[0]?.[0].messages ?? [];
  expect(messages.map(({ role }) => role)).toEqual(["user", "assistant", "user"]);
  expect(messages[1]?.content).toBe(previous.html);
  expect(messages[2]?.content).toContain("- cost: it is not on the card.");
});

test.each(["max_tokens", "refusal"])("an answer that stops for %s is a failure", async (stop) => {
  says("<style>", stop);
  await expect(draw()).rejects.toThrow(`The drawing stopped early: ${stop}.`);
});

test("a refused credential is named as one", async () => {
  sdk.create.mockRejectedValueOnce(new sdk.AuthenticationError("no"));
  await expect(draw()).rejects.toThrow(WriterAuthError);
});
