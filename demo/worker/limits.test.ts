import { expect, test } from "vitest";
import wrangler from "../wrangler.jsonc?raw";
import { ctxFor, envWith, limiterAllowing } from "./fake-env";
import { demoRateLimit } from "./limits";

const LIMITS = [
  { binding: "VISITOR_DECIDE", op: "decide", by: "visitor", limit: 120 },
  { binding: "IP_DECIDE", op: "decide", by: "address", limit: 120 },
  { binding: "VISITOR_FILL", op: "fill", by: "visitor", limit: 10 },
  { binding: "IP_FILL", op: "fill", by: "address", limit: 30 },
  { binding: "VISITOR_OTHER", op: "observe", by: "visitor", limit: 120 },
] as const;

test("the 41st decision in a minute from one visitor is a limit", async () => {
  const rateLimit = demoRateLimit(envWith({ VISITOR_DECIDE: limiterAllowing(40) }));
  const answers: (Response | null)[] = [];
  for (let i = 0; i < 41; i += 1) answers.push(await rateLimit("decide", ctxFor("visitor", `198.51.100.${String(i)}`)));
  expect(answers.slice(0, 40)).toEqual(Array.from({ length: 40 }, () => null));
  expect(answers[40]?.status).toBe(429);
  expect(await answers[40]?.json()).toEqual({ error: "limit" });
});

test("each op is held to a visitor's limit and an address's, as the Worker's config sets them", async () => {
  const configured = (JSON.parse(wrangler) as { ratelimits: { name: string; simple: { limit: number; period: number } }[] }).ratelimits;
  expect(configured.map(({ name, simple }) => ({ binding: name, ...simple }))).toEqual(LIMITS.map(({ binding, limit }) => ({ binding, limit, period: 60 })));
  for (const { binding, op, by, limit } of LIMITS) {
    const rateLimit = demoRateLimit(envWith({ [binding]: limiterAllowing(limit) }));
    const answers: (Response | null)[] = [];
    for (let i = 0; i <= limit; i += 1) {
      const ctx = by === "visitor" ? ctxFor("visitor", `address-${String(i)}`) : ctxFor(`visitor-${String(i)}`, "address");
      answers.push(await rateLimit(op, ctx));
    }
    expect(answers.filter((answer) => answer !== null).length, binding).toBe(1);
    expect(answers[limit]?.status, binding).toBe(429);
  }
});

test("a view is held to the same limits as a fill", async () => {
  for (const binding of ["VISITOR_FILL", "IP_FILL"] as const) {
    const answer = await demoRateLimit(envWith({ [binding]: limiterAllowing(0) }))("generate", ctxFor("visitor"));
    expect(await answer?.json(), binding).toEqual({ error: "limit" });
  }
});

test("limits and undo share the visitor's general limit and spend none of the day's model calls", async () => {
  for (const op of ["allowances", "grant", "revoke", "undo"] as const) {
    expect(await demoRateLimit(envWith({ CAP_DECIDE: "0", CAP_FILL: "0", CAP_GENERATE: "0" }))(op, ctxFor("visitor")), op).toBeNull();
    const answer = await demoRateLimit(envWith({ VISITOR_OTHER: limiterAllowing(0) }))(op, ctxFor("visitor"));
    expect(await answer?.json(), op).toEqual({ error: "limit" });
  }
});
