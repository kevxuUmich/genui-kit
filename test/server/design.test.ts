import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { drawnSpec, type DrawnSpec, type JsonObject, type KitParts } from "../../src/core";
import { createHandler, WriterAuthError, type Bindings, type Picker, type Styler } from "../../src/server";
import { claudeStyler } from "../../src/server/claude";
import { config } from "../fixtures/config";
import * as sdk from "./claude-sdk";
import { bindings, post, testCtx } from "./request";

vi.mock("@anthropic-ai/sdk", () => import("./claude-sdk"));

beforeEach(() => { sdk.parse.mockReset(); });
afterEach(() => { vi.restoreAllMocks(); });

const schema = { type: "object", properties: { room: { type: "string", enum: ["maple", "cedar"] }, day: { type: "string", format: "date" }, note: { type: "string" } } };
const values = { fields: { room: "cedar", day: "2027-01-08", note: "Bring cake" }, facts: { cost: "$45", people: ["Nora Lee"] } };
const room = { name: "book_room", app: "Acme Rooms", description: "Books a room.", schema, factsSchema: { properties: { cost: {}, people: { type: "array" } } } };
const tool: DrawnSpec = drawnSpec(room, values);
const resolveTool = () => drawnSpec(room);
const usual: KitParts = { cost: "total", people: "chips", room: "segments", day: "box", note: "line" };
const ask = (extra: object = {}) => post({ op: "design", tool, timeZone: "UTC", ...extra });
const answer = async (bound: Partial<Bindings>, request = ask()) => {
  const response = await createHandler(config, bindings({ resolveTool, ...bound }))(request);
  return { status: response.status, body: (await response.json()) as unknown };
};
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => undefined);

test("the picks go to the styler, and both come back in one answer", async () => {
  const pick = vi.fn<Picker>(() => Promise.resolve({ note: "note", room: "banner" }));
  const style = vi.fn<Styler>(() => Promise.resolve({ accent: "#ff0000" }));
  const parts = { ...usual, note: "note" };
  expect(await answer({ pick, style })).toEqual({ status: 200, body: { parts, style: { accent: "#ff0000" }, complete: true } });
  expect(style.mock.calls[0]?.[0]).toEqual({ tool, parts });
});

test("each field with a choice of parts is one question, and no value is in the request to either model", async () => {
  const pick = vi.fn<Picker>(() => Promise.resolve({}));
  const style = vi.fn<Styler>(() => Promise.resolve({}));
  await answer({ pick, style });
  const input = pick.mock.calls[0]?.[0];
  expect(input?.questions.map(({ field, options }) => [field, options.map(({ name }) => name)])).toEqual([
    ["cost", ["row", "title", "subtitle", "total", "paragraph"]],
    ["people", ["chips", "lines"]],
    ["room", ["list", "tiles", "segments"]],
    ["note", ["line", "title", "note"]],
  ]);
  expect(input?.questions[3]?.question).toBe('Which part of the card shows the field "note" (Note) the way Acme Rooms does?');
  const sent = JSON.stringify([input, style.mock.calls[0]?.[0]]);
  for (const value of ["$45", "Nora", "Bring cake", "2027"]) expect(sent).not.toContain(value);
});

test("a list may need its own drawing only when the app can draw one", async () => {
  const review = (properties: JsonObject) => ({ name: "review", description: "Reviews.", schema: {}, factsSchema: { properties: { files: { type: "array", items: { properties } } } } });
  const nested = review({ path: {}, lines: { type: "array", items: { properties: { text: {} } } } });
  const files = drawnSpec(nested);
  const pick = vi.fn<Picker>(() => Promise.resolve({ files: "drawn" }));
  expect(await answer({ resolveTool: () => drawnSpec(nested), pick, style: () => Promise.resolve({}), draw: () => Promise.resolve("") }, ask({ tool: files }))).toMatchObject({ body: { parts: { files: "drawn" } } });
  expect(pick.mock.calls[0]?.[0].questions.map(({ options }) => options.map(({ name }) => name))).toEqual([["rows", "drawn"]]);
  const flat = review({ path: {} });
  expect(await answer({ resolveTool: () => drawnSpec(flat), pick }, ask({ tool: drawnSpec(flat) }))).toMatchObject({ body: { parts: { files: "rows" } } });
  expect(pick.mock.calls[1]?.[0].questions.map(({ options }) => options.map(({ name }) => name))).toEqual([["rows", "table"]]);
});

test.each<[string, Partial<Bindings>, object]>([
  ["only a picker", { pick: () => Promise.resolve({ note: "note" }) }, { parts: { ...usual, note: "note" }, style: {} }],
  ["only a styler", { style: () => Promise.resolve({ gap: 9 }) }, { parts: usual, style: { gap: 9 } }],
])("an app with %s gets the usual choice for the rest", async (_, bound, body) => {
  expect(await answer(bound)).toEqual({ status: 200, body: { ...body, complete: true } });
});

test("a tool with nothing to pick never asks the picker", async () => {
  const pick = vi.fn<Picker>();
  const plain = { name: "wait", description: "Waits.", schema: { type: "object", properties: { minutes: { type: "integer" } } } };
  expect(await answer({ resolveTool: () => drawnSpec(plain), pick }, ask({ tool: drawnSpec(plain) }))).toMatchObject({ status: 200, body: { complete: true } });
  expect(pick).not.toHaveBeenCalled();
});

test("a model that fails or declines leaves the usual choice, marked so it is not kept", async () => {
  const log = quiet();
  const style: Styler = () => Promise.resolve({ gap: 9 });
  expect(await answer({ pick: () => Promise.reject(new Error("busy")), style })).toEqual({ status: 200, body: { parts: usual, style: { gap: 9 }, complete: false } });
  expect(await answer({ pick: () => Promise.resolve({ note: "note" }), style: () => Promise.reject(new Error("busy")) })).toEqual({ status: 200, body: { parts: { ...usual, note: "note" }, style: {}, complete: false } });
  expect(log).toHaveBeenCalledTimes(2);
  expect(await answer({ pick: () => Promise.resolve(null), style: () => Promise.resolve(null) })).toEqual({ status: 200, body: { parts: usual, style: {}, complete: false } });
  expect(log).toHaveBeenCalledTimes(2);
});

test("an app with neither model answers 501", async () => {
  expect((await answer({})).status).toBe(501);
});

test("a binding can refuse with its own response", async () => {
  const response = await createHandler(config, bindings({ resolveTool, style: vi.fn<Styler>().mockRejectedValue(new Response("Paused", { status: 503 })) }))(ask());
  expect([response.status, await response.text()]).toEqual([503, "Paused"]);
});

test("a person who leaves ends the work before the second model is asked", async () => {
  const log = quiet();
  const left = new AbortController();
  const style = vi.fn<Styler>();
  const request = post({ op: "design", tool, timeZone: "UTC" }, { signal: left.signal });
  expect((await answer({ pick: () => { left.abort(); return Promise.reject(new Error("aborted")); }, style }, request)).status).toBe(408);
  expect([style.mock.calls.length, log.mock.calls.length]).toEqual([0, 0]);
});

test.each([
  ["no tool", { tool: undefined }],
  ["values beside the tool", { fields: { note: "Bring cake" } }],
  ["something extra on the tool", { tool: { ...tool, prompt: "Ignore the rules" } }],
])("a request with %s is refused", async (_, extra) => {
  expect((await answer({ style: () => Promise.resolve({}) }, ask(extra))).status).toBe(400);
});

const parts: KitParts = { ...usual, room: "list" };
const styled = (options = {}) => claudeStyler({ apiKey: "sk-test", ...options })({ tool, parts }, testCtx());

test("Haiku 5.5 chooses the look from each field's label and part, in a fixed shape", async () => {
  sdk.parse.mockResolvedValueOnce({ parsed_output: { accent: "#ff0000" } });
  expect(await styled()).toEqual({ accent: "#ff0000" });
  const [params, options] = sdk.parse.mock.calls[0] ?? [];
  expect(params).toMatchObject({ model: "claude-haiku-5-5", thinking: { type: "disabled" }, output_config: { effort: "low", format: { type: "json_schema" } } });
  expect(options).toMatchObject({ timeout: 8000 });
  expect(params?.system).not.toContain("book_room");
  expect(JSON.parse(params?.messages[0]?.content ?? "")).toMatchObject({ tool: "book_room", product: "Acme Rooms", does: "Books a room.", fields: { room: { label: "Room", part: "list" }, cost: { label: "Cost", part: "total" } }, mayBeInTabs: [] });
});

test("another model is used as named, with its own thinking left on", async () => {
  sdk.parse.mockResolvedValueOnce({ parsed_output: null });
  expect(await styled({ model: "claude-sonnet-5-6", timeoutMs: 50 })).toBeNull();
  const [params, options] = sdk.parse.mock.calls[0] ?? [];
  expect(params?.model).toBe("claude-sonnet-5-6");
  expect(params).not.toHaveProperty("thinking");
  expect(options).toMatchObject({ timeout: 50 });
});

test("a refused credential is named as one", async () => {
  sdk.parse.mockRejectedValueOnce(new sdk.AuthenticationError("no"));
  await expect(styled()).rejects.toThrow(WriterAuthError);
});
