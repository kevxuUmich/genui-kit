import { listDurableObjectIds, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, expect, test, vi } from "vitest";
import { ctxFor, envWith, limiterAllowing } from "./fake-env";
import { demoRateLimit } from "./limits";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("past the day's cap the route answers cap, and the next UTC day starts again", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-16T23:59:00Z") });
  const logs = vi.spyOn(console, "log").mockImplementation(() => undefined);
  const rateLimit = demoRateLimit(envWith({ CAP_DECIDE: "2", VISITOR_FILL: limiterAllowing(0) }));
  expect(await rateLimit("decide", ctxFor("a"))).toBeNull();
  expect(await rateLimit("decide", ctxFor("b"))).toBeNull();
  const capped = await rateLimit("decide", ctxFor("c"));
  expect(capped?.status).toBe(429);
  expect(await capped?.json()).toEqual({ error: "cap" });
  expect(await (await rateLimit("fill", ctxFor("a")))?.json()).toEqual({ error: "limit" });
  expect(logs).not.toHaveBeenCalled();

  vi.setSystemTime(new Date("2026-12-17T00:00:01Z"));
  expect(await rateLimit("decide", ctxFor("c"))).toBeNull();
  expect(logs.mock.calls.map(([line]) => JSON.parse(String(line)) as unknown)).toEqual([{ day: "2026-12-16", decisions: 2, fills: 0, limits: 1, caps: 1 }]);
  const [id] = await listDurableObjectIds(env.DAILY_CAP);
  if (!id) throw new Error("The cap was never asked.");
  const days = await runInDurableObject(env.DAILY_CAP.get(id), (_, state) => state.storage.sql.exec("SELECT day FROM days").toArray());
  expect(days).toEqual([{ day: "2026-12-17" }]);
});
