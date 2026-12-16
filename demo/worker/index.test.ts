import { expect, test } from "vitest";
import worker from "./index";

const ORIGIN = "https://demo.example";
const post = (body: unknown) =>
  new Request(`${ORIGIN}/api/genui`, { method: "POST", headers: { "Content-Type": "application/json", Origin: ORIGIN }, body: JSON.stringify(body) });

test("with neither key set, the route answers that the cap is reached", async () => {
  const response = await worker.fetch(post({ op: "decide", text: "email dana the q3 deck" }), {});
  expect(response.status).toBe(429);
  expect(await response.json()).toEqual({ error: "cap" });
});

test("a new visitor is answered under the cookie the route gives them", async () => {
  const response = await worker.fetch(post({ op: "observe", event: { messageId: "m1", action: "none", probabilities: { none: 1 }, source: "offline", model: null, outcome: "left" } }), { TYPESAFE_API_KEY: "test" });
  expect(response.status).toBeLessThan(300);
  expect(response.headers.get("Set-Cookie")).toMatch(/^gk_visitor=[0-9a-f-]{36};/u);
});
