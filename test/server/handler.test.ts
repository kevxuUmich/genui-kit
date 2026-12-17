import { expect, test, vi } from "vitest";
import { createHandler } from "../../src/server";
import { config } from "../fixtures/config";
import { bindings, classifier, post } from "./request";

const decideBody = { op: "decide", text: "email dana the q3 deck", timeZone: "America/New_York" };

test("each guard answers before identify or any binding runs", async () => {
  const identify = vi.fn(() => ({ org: "o1", user: "u1" }));
  const handle = createHandler(config, bindings({ identify }));
  const get = new Request("https://app.example/api/genui", { method: "GET" });
  expect((await handle(get)).status).toBe(405);
  expect((await handle(post(decideBody, { contentType: "text/plain" }))).status).toBe(415);
  expect((await handle(post({ op: "decide", text: "a".repeat(17000), timeZone: "America/New_York" }))).status).toBe(413);
  expect((await handle(post(decideBody, { origin: "https://evil.example" }))).status).toBe(403);
  expect(identify).not.toHaveBeenCalled();
  const classify = vi.fn(async () => null);
  const anonymous = createHandler(config, bindings({ identify: () => null, classify: classifier(classify) }));
  const response = await anonymous(post(decideBody));
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: "unauthorized" });
  expect(classify).not.toHaveBeenCalled();
});

test("a list of origins refuses a missing Origin, and a predicate decides alone", async () => {
  expect((await createHandler(config, bindings())(post(decideBody, { origin: null }))).status).toBe(403);
  const predicate = createHandler(config, bindings({ origins: (origin) => origin === null }));
  expect((await predicate(post(decideBody, { origin: null }))).status).toBe(200);
  expect((await predicate(post(decideBody))).status).toBe(403);
});

test("a binding's own Response is returned as it is", async () => {
  const handle = createHandler(config, bindings({ identify: () => { throw Response.redirect("https://app.example/login", 302); } }));
  const response = await handle(post(decideBody));
  expect(response.status).toBe(302);
  expect(response.headers.get("Location")).toBe("https://app.example/login");
});

test("headers a binding sets reach the response", async () => {
  const classify = classifier(async (_input, ctx) => {
    ctx.setHeader("Set-Cookie", "session=fresh");
    return null;
  });
  const response = await createHandler(config, bindings({ classify }))(post(decideBody));
  expect(response.headers.get("Set-Cookie")).toBe("session=fresh");
});

test("an observe event with text in it is refused", async () => {
  const observe = vi.fn(async () => {});
  const handle = createHandler(config, bindings({ observe }));
  const event = { messageId: "m1", action: "send_email", probabilities: { send_email: 1 }, source: "pin", model: null, outcome: "sent" };
  expect((await handle(post({ op: "observe", event: { ...event, text: "hi" }, timeZone: "America/New_York" }))).status).toBe(400);
  expect((await handle(post({ op: "observe", event, timeZone: "America/New_York" }))).status).toBe(204);
  expect(observe).toHaveBeenCalledOnce();
});

test("a body that is not JSON is a bad request", async () => {
  expect((await createHandler(config, bindings())(post("{not json"))).status).toBe(400);
});

test("anything else a binding throws is a server error that never echoes the message", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const observe = vi.fn(async () => { throw new Error("boom"); });
  const event = { messageId: "m1", action: "send_email", probabilities: { send_email: 1 }, source: "pin", model: null, outcome: "sent" };
  const response = await createHandler(config, bindings({ observe }))(post({ op: "observe", event, timeZone: "America/New_York" }));
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ error: "server" });
  error.mockRestore();
});

test("every binding gets the time zone its request carries", async () => {
  const zones: string[] = [];
  const seen = (op: string, timeZone: string) => { zones.push(`${op} ${timeZone}`); };
  const dana = { id: "c1", label: "Dana Lee", detail: "dana.lee@company.example", value: "dana.lee@company.example" };
  const event = { messageId: "m1", action: "send_email", probabilities: { send_email: 1 }, source: "pin", model: null, outcome: "sent" };
  const handle = createHandler(
    config,
    bindings({
      classify: classifier(async (_input, ctx) => {
        seen("decide", ctx.timeZone);
        return { probabilities: { send_email: 0.9, none: 0.1 }, model: "m-1" };
      }),
      context: { create_event: async (_query, ctx) => { seen("context", ctx.timeZone); return null; } },
      run: { send_email: async (_fields, ctx) => { seen("run", ctx.timeZone); return { id: "msg-1" }; } },
      observe: async (_event, ctx) => { seen("observe", ctx.timeZone); },
    }),
  );
  const timeZone = "Asia/Tokyo";
  const bodies = [
    { ...decideBody, timeZone },
    { op: "context", action: "create_event", query: { week: "2026-12-14" }, timeZone },
    { op: "run", action: "send_email", fields: { to: [dana], subject: "Q3", body: "Hi Dana" }, key: "k-12345678", text: "hi", timeZone },
    { op: "observe", event, timeZone },
  ];
  for (const body of bodies) expect((await handle(post(body))).status, body.op).toBeLessThan(300);
  expect(zones).toEqual(["decide Asia/Tokyo", "context Asia/Tokyo", "run Asia/Tokyo", "observe Asia/Tokyo"]);
});
