import { afterEach, expect, test, vi } from "vitest";
import { envWith, KEYS, origin, post } from "./fake-env";
import worker from "./index";

const TEXT = "email ines the plum ledger before noon";
const MARK = "plum ledger";

afterEach(() => {
  vi.restoreAllMocks();
});

const shown = (value: unknown): string => {
  if (value instanceof Error) return `${value.name}: ${value.message} ${value.stack ?? ""}`;
  return typeof value === "string" ? value : JSON.stringify({ value });
};

test("a new visitor is answered under the cookie the route gives them", async () => {
  const event = { messageId: "m1", action: "none", probabilities: { none: 1 }, source: "offline", model: null, outcome: "left" };
  const response = await worker.fetch(post(origin(), { op: "observe", event, timeZone: "UTC" }), envWith({ TYPESAFE_API_KEY: "test-key" }));
  expect(response.status).toBeLessThan(300);
  expect(response.headers.get("Set-Cookie")).toMatch(/^gk_visitor=[0-9a-f-]{36};/u);
});

test("a cap of 0, or no keys at all, turns the live path off", async () => {
  const provider = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("A test never asks a provider."));
  const answers = [
    await worker.fetch(post(origin(), { op: "decide", text: TEXT, timeZone: "UTC" }), envWith({ ...KEYS, CAP_DECIDE: "0" })),
    await worker.fetch(post(origin(), { op: "fill", text: TEXT, action: "send_email", timeZone: "UTC" }), envWith({ ...KEYS, CAP_FILL: "0" })),
    await worker.fetch(post(origin(), { op: "generate", text: TEXT, timeZone: "UTC" }), envWith({ ...KEYS, CAP_GENERATE: "0" })),
    await worker.fetch(post(origin(), { op: "decide", text: TEXT, timeZone: "UTC" }), envWith()),
  ];
  for (const answer of answers) {
    expect(answer.status).toBe(429);
    expect(await answer.json()).toEqual({ error: "cap" });
  }
  expect(provider).not.toHaveBeenCalled();
});

test("Gemini picks the card ahead of TypeSafe when its key is set, and Claude writes it", async () => {
  const asked: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const { hostname } = new URL(new Request(input, init).url);
    asked.push(hostname);
    return Promise.resolve(hostname === "generativelanguage.googleapis.com"
      ? Response.json({ answers: { action: { probabilities: { send_email: 0.9, none: 0.1 } } } })
      : Response.json({ type: "error", error: { type: "invalid_request_error", message: "no" } }, { status: 400 }));
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const at = origin();
  const env = envWith({ ...KEYS, GEMINI_API_KEY: "test-key" });
  const decided = await worker.fetch(post(at, { op: "decide", text: TEXT, timeZone: "UTC" }), env);
  expect(await decided.json()).toMatchObject({ decision: { action: "send_email", source: "model", model: "gemini-decision-2" } });
  await (await worker.fetch(post(at, { op: "fill", text: TEXT, action: "send_email", timeZone: "UTC" }), env)).arrayBuffer();
  expect(new Set(asked)).toEqual(new Set(["generativelanguage.googleapis.com", "api.anthropic.com"]));
});

test("a Gemini key alone turns the live path on", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ answers: { action: { probabilities: { none: 1 } } } }));
  const response = await worker.fetch(post(origin(), { op: "decide", text: TEXT, timeZone: "UTC" }), envWith({ GEMINI_API_KEY: "test-key" }));
  expect(response.status).toBe(200);
});

test.each([["TypeSafe", KEYS], ["Gemini", { ...KEYS, GEMINI_API_KEY: "test-key" }]])("the route logs no text when %s decides", async (_, keys) => {
  const lines: string[] = [];
  for (const level of ["debug", "error", "info", "log", "warn"] as const) {
    vi.spyOn(console, level).mockImplementation((...values: unknown[]) => {
      lines.push(values.map(shown).join(" "));
    });
  }
  const asked: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const body = await new Request(input, init).text();
    asked.push(body);
    return Response.json({ type: "error", error: { type: "invalid_request_error", message: `Cannot read ${body}` } }, { status: 400 });
  });
  const at = origin();
  const env = envWith(keys);
  await (await worker.fetch(post(at, { op: "decide", text: TEXT, timeZone: "UTC" }), env)).text();
  await (await worker.fetch(post(at, { op: "fill", text: TEXT, action: "send_email", timeZone: "UTC" }), env)).arrayBuffer();
  expect(asked.filter((body) => body.includes(MARK)).length).toBeGreaterThanOrEqual(2);
  expect(lines.filter((line) => line.includes("failed")).length).toBeGreaterThanOrEqual(2);
  expect(lines.filter((line) => line.includes(MARK))).toEqual([]);
});

test("a view that fails is logged without a word of the request", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ type: "error", error: { type: "invalid_request_error", message: TEXT } }, { status: 400 }));
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const response = await worker.fetch(post(origin(), { op: "generate", text: TEXT, timeZone: "UTC" }), envWith(KEYS));
  expect(await response.text()).toBe('{"end":"cut"}\n');
  expect(log).toHaveBeenCalled();
  expect(log.mock.calls.flat().map(shown).join(" ")).not.toContain(MARK);
});

test("the hosted route keeps no limits, so it can never let an agent act alone under one", async () => {
  const at = origin();
  for (const request of [{ op: "allowances" }, { op: "revoke", id: "limit-1" }]) {
    const response = await worker.fetch(post(at, { ...request, timeZone: "UTC" }), envWith(KEYS));
    expect(response.status, request.op).toBe(501);
  }
});
