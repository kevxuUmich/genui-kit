import { expect, test } from "vitest";
import { fixture } from "./fixture";
import { contextFor, dayText, describe, emptyText, factList, optionsFor, productOf, purchaseEffects, purchaseQuery, quantityOf, readPurchase, tagsOf, totalOf, unreadableProduct, type Product } from "./logic";

const { context } = fixture;
const [crew, wool, ankle] = context.products as [Product, Product, Product];
const lamp: Product = { id: "led-lamp", label: "LED desk lamp", detail: "Three brightness levels", price: 19.99, rating: 4.2, arrives: "2026-12-18" };

test("a purchase keeps the item and reads a count in digits or words", () => {
  expect(readPurchase("buy a pair of socks from amazon")).toEqual({ item: "pair of socks", quantity: "1" });
  expect(readPurchase("Order two phone chargers on Amazon.")).toEqual({ item: "phone chargers", quantity: "2" });
  expect(readPurchase("could you please get me 12 AA batteries from amazon.com please?")).toEqual({ item: "AA batteries", quantity: "12" });
  expect(readPurchase("order from Amazon a desk lamp")).toEqual({ item: "desk lamp", quantity: "1" });
  expect(readPurchase("buy 3M tape from amazon")).toEqual({ item: "3M tape", quantity: "1" });
  expect(readPurchase("reorder my socks from amazon")).toEqual({ item: "my socks", quantity: "1" });
});

test("a request that names no item or no usable count leaves that field to fill", () => {
  for (const text of ["", "buy a product", "buy something from amazon", "order from amazon", "buy a"]) {
    expect(readPurchase(text), text).toEqual({ item: "", quantity: "1" });
  }
  for (const count of ["0", "-2", "2.5", "1,000"]) {
    expect(readPurchase(`buy ${count} mugs from amazon`), count).toEqual({ item: "mugs", quantity: null });
  }
});

test.each(["0", "-1", "1.5", "1000", "1e2", "abc", ""])("rejects a quantity of '%s'", (value) => {
  expect(quantityOf(value)).toBeNull();
});

test("the context is asked for by the trimmed item, and not before there is one", () => {
  expect(purchaseQuery({ item: "  socks " })).toEqual({ item: "socks" });
  expect(purchaseQuery({ item: " " })).toBeNull();
  expect(purchaseQuery({ item: null })).toBeNull();
});

test("only a whole product is read as the selected one", () => {
  expect(productOf({ product: crew })).toEqual(crew);
  for (const product of [null, "crew-socks", { ...crew, price: "16.99" }, { id: "crew-socks" }]) expect(productOf({ product })).toBeNull();
  expect(productOf({})).toBeNull();
});

test("a product that cannot be read is named, and no product is not one of those", () => {
  for (const product of [{ ...crew, price: "16.99" }, { ...crew, arrives: "Friday" }, { id: "crew-socks", label: "Crew socks, 6 pairs" }]) {
    expect(unreadableProduct({ product })).toBe("Crew socks, 6 pairs");
  }
  expect(unreadableProduct({ product: "crew-socks" })).toBe("crew-socks");
  for (const product of [{ id: "crew-socks" }, { label: 7 }, { label: " " }, "", 7, []]) expect(unreadableProduct({ product })).toBe("Unknown product");
  for (const fields of [{}, { product: null }, { product: crew }]) expect(unreadableProduct(fields)).toBeNull();
});

test("an arrival is a calendar date, whatever else an engine can parse", () => {
  for (const arrives of ["Friday", "Dec 18 2026", "2026-12-18T00:00:00Z", "2026-12", "2026-02-30", "2026-13-01"]) {
    expect(productOf({ product: { ...crew, arrives } }), arrives).toBeNull();
  }
  expect(contextFor({ ...context, today: "Dec 16 2026" })).toBeNull();
});

test("the context is read only when it is whole", () => {
  expect(contextFor(context)).toEqual(context);
  expect(contextFor({ ...context, usual: null })).toMatchObject({ usual: null });
  expect(contextFor(undefined)).toBeNull();
  expect(contextFor({ ...context, usual: { id: "crew-socks" } })).toBeNull();
  expect(contextFor({ ...context, products: [crew, { id: "wool-socks" }] })).toBeNull();
});

test("the empty line names the item that was answered, and says nothing while there are options", () => {
  const none = { ...context, item: "kayak", usual: null, products: [] };
  expect(emptyText({ item: "kayak" }, none)).toBe("No match for “kayak”. Try another item.");
  expect(emptyText({ item: "kayaks for two" }, none)).toBe("No match for “kayak”. Try another item.");
  expect(emptyText({ item: "kayak", product: crew }, none)).toBe("No match for “kayak”. Try another item.");
  expect(emptyText({ item: "desk lamp" }, context)).toBe("");
  expect(emptyText({ item: "desk lamp" }, null)).toBe("No options yet.");
  expect(emptyText({ item: "socks", product: crew }, null)).toBe("");
  expect(emptyText({ item: " " }, null)).toBe("");
});

test("up to three options show, the usual first, and picking one keeps the order", () => {
  expect(optionsFor(null, { ...context, products: [wool, ankle, crew] })).toEqual([crew, wool, ankle]);
  expect(optionsFor(null, { ...context, products: [wool, ankle, crew, lamp] })).toEqual([crew, wool, ankle]);
  expect(optionsFor(ankle, context)).toEqual([crew, wool, ankle]);
  expect(optionsFor(null, null)).toEqual([]);
});

test("the selected product is always one of the options, as it will be ordered", () => {
  expect(optionsFor(lamp, context)).toEqual([lamp, crew, wool]);
  expect(optionsFor(lamp, { ...context, products: [crew, wool, ankle, lamp] })).toEqual([lamp, crew, wool]);
  expect(optionsFor(crew, null)).toEqual([crew]);
  const picked = { ...wool, price: 25.99 };
  expect(optionsFor(picked, context)).toEqual([crew, picked, ankle]);
});

test("a tag names the usual, and the one option that wins outright", () => {
  expect(tagsOf(crew, [crew, wool, ankle], context)).toEqual(["Your usual", "Fastest"]);
  expect(tagsOf(wool, [crew, wool, ankle], context)).toEqual(["Top rated"]);
  expect(tagsOf(ankle, [crew, wool, ankle], context)).toEqual(["Cheapest"]);
  expect(tagsOf(ankle, [ankle, { ...ankle, id: "same" }], context)).toEqual([]);
  const twin = { ...ankle, id: "same" };
  expect(tagsOf(ankle, [ankle, twin], { ...context, products: [ankle, twin] })).toEqual([]);
  expect(tagsOf(lamp, [lamp], null)).toEqual([]);
});

test("a product the current item does not list neither wins a tag nor takes one", () => {
  const cheap = { ...lamp, price: 1, rating: 5, arrives: "2026-12-16" };
  expect(tagsOf(cheap, [cheap, crew, wool], context)).toEqual([]);
  expect(tagsOf(crew, [cheap, crew, wool], context)).toEqual(["Your usual", "Cheapest", "Fastest"]);
  expect(tagsOf(wool, [cheap, crew, wool], context)).toEqual(["Top rated"]);
  expect(tagsOf(crew, [crew, wool], null)).toEqual([]);
});

test("a day reads as people say it, and names the year only when it is another one", () => {
  expect(["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-23"].map((day) => dayText(day, "2026-12-16"))).toEqual(["Today", "Tomorrow", "Friday", "Dec 23"]);
  expect(dayText("2026-12-15", "2026-12-16")).toBe("Dec 15");
  expect(dayText("2027-01-02", "2026-12-30")).toBe("Saturday");
  expect(dayText("2025-10-03", "2026-12-16")).toBe("Oct 3, 2025");
  expect(dayText("2026-12-18", undefined)).toBe("Dec 18");
});

test("the facts say what was paid last time, the price now and the arrival", () => {
  const paid = (price: number, boughtOn = "2026-10-03") => ({ ...context, usual: { id: "crew-socks", boughtOn, price } });
  expect(factList(crew, context)).toEqual(["Bought Oct 3", "$16.99, up $1.00", "Arrives Friday"]);
  expect(factList(crew, paid(17.99))).toEqual(["Bought Oct 3", "$16.99, down $1.00", "Arrives Friday"]);
  expect(factList(crew, paid(16.99))).toEqual(["Bought Oct 3", "$16.99, same price", "Arrives Friday"]);
  expect(factList(crew, paid(15.99, "2025-10-03"))).toEqual(["Bought Oct 3, 2025", "$16.99, up $1.00", "Arrives Friday"]);
  expect(factList(wool, context)).toEqual(["$27.99", "Arrives Monday"]);
  expect(factList({ ...wool, arrives: "2026-12-17" }, context)).toEqual(["$27.99", "Arrives tomorrow"]);
  expect(factList({ ...wool, arrives: "2026-12-16" }, context)).toEqual(["$27.99", "Arrives today"]);
  expect(factList(crew, paid(16.99, "2026-12-16"))).toEqual(["Bought today", "$16.99, same price", "Arrives Friday"]);
  expect(factList(crew, null)).toEqual(["$16.99", "Arrives Dec 18"]);
});

test("the total needs a product and a usable quantity", () => {
  expect(totalOf(crew, "3")).toBe("$50.97");
  expect(totalOf(wool, "999")).toBe("$27,962.01");
  expect(totalOf(crew, null)).toBe("-");
  expect(totalOf(crew, "1.5")).toBe("-");
  expect(totalOf(null, "3")).toBe("-");
});

test("an edit reads out the new total, a cleared product or an unusable quantity", () => {
  expect(describe({ product: wool }, { quantity: "2" })).toBe("Total $55.98");
  expect(describe({ quantity: "3" }, { product: crew, quantity: "1" })).toBe("Total $50.97");
  expect(describe({ product: wool }, { quantity: null })).toBe("");
  expect(describe({ item: "desk", product: null }, { product: crew })).toBe("Product cleared. Choose one to continue.");
  expect(describe({ item: "desk", product: null }, { product: "crew-socks" })).toBe("Product cleared. Choose one to continue.");
  expect(describe({ item: "desk l", product: null }, { product: null, quantity: "1" })).toBe("");
  expect(describe({ item: "pair of socks " }, { product: crew, quantity: "1" })).toBe("");
  expect(describe({ quantity: null }, { product: crew, quantity: "1" })).toBe("Enter a whole number from 1 to 999.");
});

test("an order spends the price times the quantity, on that product", () => {
  expect(purchaseEffects({ product: crew, quantity: "3" })).toEqual({ item: { id: "crew-socks", label: "Crew socks, 6 pairs" }, money: { amount: 50.97, currency: "USD" } });
  for (const fields of [{ product: "crew-socks", quantity: "1" }, { product: crew, quantity: "1.5" }, { product: crew }]) expect(() => purchaseEffects(fields)).toThrow("cannot be read");
});
