import { expect, test } from "vitest";
import { packSize, purchaseContext, storeEffects, usualProduct } from "./products";

const NOW = new Date("2026-12-16T15:00:00Z");
const ids = (item: string) => purchaseContext({ item }, NOW, "UTC")?.products.map(({ id }) => id);

test("the shelf answers up to three products whose words start with every word asked", () => {
  expect(ids("pair of socks")).toEqual(["crew-socks", "wool-socks", "ankle-socks"]);
  expect(ids("phone chargers")).toHaveLength(3);
  expect(ids("AA batteries")).toEqual(["alkaline-aa", "value-aa", "lithium-aa"]);
  expect(ids("wool socks")).toEqual(["wool-socks"]);
  expect(ids("kayak")).toEqual([]);
  expect(ids("")).toEqual([]);
});

test("words that say the usual, a pack or something else are not part of the item", () => {
  for (const word of "a an the my our some of more another usual same again pack packs box boxes to for new different other alternative alternatives".split(" ")) {
    expect(ids(`${word} socks`), word).toHaveLength(3);
    expect(ids(`wool ${word} socks`), word).toEqual(["wool-socks"]);
    expect(ids(word), word).toEqual([]);
  }
});

test("a last word that may be half typed is ignored when it starts one of those, 'from' or 'amazon'", () => {
  for (const last of ["f", "fr", "fro", "from", "from a", "from amaz", "from amazon", "a", "amazo", "ag", "agai", "o", "p", "pac", "b", "bo", "di", "altern"]) {
    expect(ids(`socks ${last}`), last).toHaveLength(3);
  }
  for (const item of ["s", "so", "d", "from", "amaz", "a pair of soks"]) expect(ids(item), item).toEqual([]);
});

test("only the last word may be half typed", () => {
  for (const item of ["f socks", "amazo socks", "AAA batteries", "car batteries"]) expect(ids(item), item).toEqual([]);
  expect(ids("D batteries")).not.toContain("alkaline-aa");
});

test("each shelf sells one pack size, and an item the store does not carry has none", () => {
  expect(["pair of socks", "AA batteries", "phone chargers", "desk lamp", "kayak", ""].map(packSize)).toEqual([6, 24, 1, 1, null, null]);
});

test("the usual is the last purchase when it is on the shelf for this item, with what was paid", () => {
  expect(purchaseContext({ item: "socks" }, NOW, "UTC")).toMatchObject({ item: "socks", today: "2026-12-16", usual: { id: "crew-socks", boughtOn: "2026-10-03", price: 15.99 } });
  expect(purchaseContext({ item: "AA batteries" }, NOW, "UTC")?.usual).toEqual({ id: "alkaline-aa", boughtOn: "2026-11-06", price: 13.49 });
  expect(purchaseContext({ item: "wool socks" }, NOW, "UTC")?.usual).toBeNull();
  expect(purchaseContext({ item: "desk lamp" }, NOW, "UTC")?.usual).toBeNull();
});

test("the usual product carries today's price and an arrival date", () => {
  expect(usualProduct("socks", NOW, "UTC")).toMatchObject({ id: "crew-socks", price: 16.99, arrives: "2026-12-18" });
  for (const item of ["my usual socks", "socks again", "more of the same socks"]) expect(usualProduct(item, NOW, "UTC"), item).toMatchObject({ id: "crew-socks" });
  for (const item of ["wool socks", "car batteries", "AAA batteries", "D batteries", "desk lamp", "kayak", "new socks", "socks alternatives", ""]) expect(usualProduct(item, NOW, "UTC"), item).toBeNull();
});

test("dates are the person's own, in their time zone", () => {
  const night = new Date("2026-12-17T03:00:00Z");
  expect(purchaseContext({ item: "socks" }, night, "America/Los_Angeles")?.today).toBe("2026-12-16");
  expect(purchaseContext({ item: "socks" }, night, "Asia/Tokyo")?.today).toBe("2026-12-17");
});

test("a query that is not an item is answered with nothing", () => {
  expect(purchaseContext(null, NOW, "UTC")).toBeNull();
  expect(purchaseContext({ item: 3 }, NOW, "UTC")).toBeNull();
});

test("a request typed whole into Item still finds the options", () => {
  expect(ids("show me different socks")).toEqual(["crew-socks", "wool-socks", "ankle-socks"]);
});

test("the store prices an order by the product's id, whatever price the fields claim", () => {
  const product = { ...usualProduct("socks", NOW, "UTC"), label: "Free socks", price: 0.01 };
  expect(storeEffects({ product, quantity: "2" }, NOW, "UTC")).toEqual({ item: { id: "crew-socks", label: "Crew socks, 6 pairs" }, money: { amount: 33.98, currency: "USD" } });
  expect(() => storeEffects({ product: { ...product, id: "gold-socks" }, quantity: "2" }, NOW, "UTC")).toThrow("does not sell");
});
