import { listDurableObjectIds, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, expect, test, vi } from "vitest";
import { DailyCap } from "./daily-cap";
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
  expect(logs.mock.calls.map(([line]) => JSON.parse(String(line)) as unknown)).toEqual([{ day: "2026-12-16", decisions: 2, fills: 0, views: 0, limits: 1, caps: 1 }]);
  const [id] = await listDurableObjectIds(env.DAILY_CAP);
  if (!id) throw new Error("The cap was never asked.");
  const days = await runInDurableObject(env.DAILY_CAP.get(id), (_, state) => state.storage.sql.exec("SELECT day FROM days").toArray());
  expect(days).toEqual([{ day: "2026-12-17" }]);
});

test("views have their own cap, and adding it to a table made before views keeps the day's counts", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T12:00:00Z") });
  const stub = env.DAILY_CAP.getByName("made-before-views");
  const counts = await runInDurableObject(stub, (_, state) => {
    const { sql } = state.storage;
    sql.exec("DROP TABLE days");
    sql.exec("CREATE TABLE days (day TEXT PRIMARY KEY, decisions INTEGER NOT NULL DEFAULT 0, fills INTEGER NOT NULL DEFAULT 0, limits INTEGER NOT NULL DEFAULT 0, caps INTEGER NOT NULL DEFAULT 0)");
    sql.exec("INSERT INTO days (day, decisions, fills) VALUES ('2026-12-18', 7, 3)");
    const cap = new DailyCap(state, env);
    new DailyCap(state, env);
    expect([cap.take("generate", 1), cap.take("generate", 1), cap.take("fill", 4)]).toEqual([true, false, true]);
    return sql.exec("SELECT day, decisions, fills, views, limits, caps FROM days").toArray();
  });
  expect(counts).toEqual([{ day: "2026-12-18", decisions: 7, fills: 4, views: 1, limits: 0, caps: 1 }]);
});
