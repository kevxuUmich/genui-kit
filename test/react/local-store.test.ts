import { expect, test } from "vitest";
import { localCorrections } from "../../src/react";

function memoryStorage(): Storage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get length() {
      return data.size;
    },
    clear: () => { data.clear(); },
    getItem: (name) => data.get(name) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (name) => data.delete(name),
    setItem: (name, value) => data.set(name, value),
  };
}

const who = { org: "o1", user: "u1" };

test("corrections are kept per org and person, normalised, and only for three words or more", async () => {
  const storage = memoryStorage();
  const store = localCorrections(who, storage);
  await store.save("Email Dana the Q3 deck!", "send_email");
  await store.save("hi there", "send_email");
  expect(await store.list()).toEqual([{ text: "email dana the q3 deck", action: "send_email", savedAt: expect.any(Number) as number }]);
  expect([...storage.data.keys()]).toEqual(["genui:corrections:o1:u1"]);
  expect(await localCorrections({ org: "o2", user: "u1" }, storage).list()).toEqual([]);
  await store.remove("email dana the q3 deck.");
  expect(await store.list()).toEqual([]);
});

test("at most 200 are kept, the oldest dropped first", async () => {
  const store = localCorrections(who, memoryStorage());
  for (let n = 0; n < 205; n += 1) await store.save(`email person number ${String(n)}`, "send_email");
  const list = await store.list();
  expect(list).toHaveLength(200);
  expect(list[0]?.text).toBe("email person number 5");
});

test("a broken, foreign or missing store reads as no corrections and never throws", async () => {
  const storage = memoryStorage();
  storage.setItem("genui:corrections:o1:u1", "{not json");
  expect(await localCorrections(who, storage).list()).toEqual([]);
  storage.setItem("genui:corrections:o1:u1", JSON.stringify([{ text: "email dana the deck", action: 3 }, null, { text: "ping the team now", action: "post_message", savedAt: 2 }]));
  expect(await localCorrections(who, storage).list()).toEqual([{ text: "ping the team now", action: "post_message", savedAt: 2 }]);
  const full = memoryStorage();
  full.setItem = () => {
    throw new DOMException("full", "QuotaExceededError");
  };
  await expect(localCorrections(who, full).save("email dana the deck", "send_email")).resolves.toBeUndefined();
  await expect(localCorrections(who, undefined).list()).resolves.toEqual([]);
});
