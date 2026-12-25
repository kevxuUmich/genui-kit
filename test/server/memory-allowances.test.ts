import { expect, test } from "vitest";
import type { Allowance, Use } from "../../src/core";
import { memoryAllowances } from "../../src/server";
import { ctxOf, now, socks } from "./shop";

const DAY = 86_400_000;
const later = (days: number) => new Date(now.getTime() + days * DAY);
const use = (key: string, amount: number, allowance: Allowance = socks, at = now): Use => ({ allowance, key, amount, at: at.toISOString() });

test("a key counts once, and gives everything back when released", async () => {
  const store = memoryAllowances();
  await store.save(socks, ctxOf());
  for (let i = 0; i < 5; i += 1) expect(await store.reserve(use("k1", 20), ctxOf())).toBe("held");
  expect(await store.list(ctxOf())).toEqual([{ allowance: socks, used: { times: 1, amount: 20 } }]);
  await store.release("k1", ctxOf());
  expect(await store.list(ctxOf())).toEqual([{ allowance: socks, used: { times: 0, amount: 0 } }]);
});

test("a key that comes back for more money must fit again", async () => {
  const store = memoryAllowances();
  await store.save(socks, ctxOf());
  await store.reserve(use("k1", 5), ctxOf());
  await store.reserve(use("k2", 20), ctxOf());
  expect(await store.reserve(use("k1", 50), ctxOf())).toBe("total");
  expect(await store.reserve(use("k1", 40), ctxOf())).toBe("held");
  expect(await store.list(ctxOf())).toEqual([{ allowance: socks, used: { times: 2, amount: 60 } }]);
});

test("a key that comes back at a lower price frees nothing", async () => {
  const store = memoryAllowances();
  await store.save(socks, ctxOf());
  await store.reserve(use("k1", 20), ctxOf());
  expect(await store.reserve(use("k1", 1), ctxOf())).toBe("held");
  expect(await store.list(ctxOf())).toEqual([{ allowance: socks, used: { times: 1, amount: 20 } }]);
});

test("uses leave the window after its days, and the stored limit decides whatever terms the caller sends", async () => {
  const store = memoryAllowances();
  const once = { ...socks, times: 1 };
  await store.save(once, ctxOf());
  expect(await store.reserve(use("k1", 20), ctxOf())).toBe("held");
  expect(await store.reserve(use("k2", 20, { ...once, times: 99 }), ctxOf())).toBe("times");
  expect(await store.reserve(use("k2", 20, once, later(29)), ctxOf("o1", "u1", later(29)))).toBe("times");
  expect(await store.reserve(use("k1", 20, once, later(30)), ctxOf("o1", "u1", later(30)))).toBe("held");
  expect(await store.reserve(use("k2", 20, once, later(30)), ctxOf("o1", "u1", later(30)))).toBe("times");
});

test("a limit taken back, or another person's, is gone", async () => {
  const store = memoryAllowances();
  await store.save(socks, ctxOf());
  await store.remove(socks.id, ctxOf("o1", "u2"));
  expect(await store.reserve(use("k1", 5), ctxOf("o1", "u2"))).toBe("gone");
  expect(await store.reserve(use("k1", 5), ctxOf("o2", "u1"))).toBe("gone");
  expect(await store.reserve(use("k1", 5), ctxOf())).toBe("held");
  await store.release("k1", ctxOf("o1", "u2"));
  expect(await store.list(ctxOf())).toEqual([{ allowance: socks, used: { times: 1, amount: 5 } }]);
  await store.remove(socks.id, ctxOf());
  expect(await store.reserve(use("k1", 5), ctxOf())).toBe("gone");
  expect(await store.list(ctxOf())).toEqual([]);
});

test("memory is bounded: the oldest limits and people are forgotten first, and their actions ask again", async () => {
  const store = memoryAllowances();
  for (let i = 0; i <= 50; i += 1) await store.save({ ...socks, id: `a-${String(i)}` }, ctxOf());
  const kept = await store.list(ctxOf());
  expect([kept.length, kept[0]?.allowance.id]).toEqual([50, "a-1"]);
  for (let i = 0; i < 2000; i += 1) await store.remove("any", ctxOf("o1", `stranger-${String(i)}`));
  expect(await store.list(ctxOf())).toHaveLength(50);
  for (let i = 0; i < 1000; i += 1) await store.save(socks, ctxOf("o1", `person-${String(i)}`));
  expect(await store.list(ctxOf())).toEqual([]);
});
