import { expect, test } from "vitest";
import { estimate, readTrade, tradeEffects } from "./logic";

test("orders use sample prices and preserve the requested unit", () => {
  const buy = readTrade("buy $100 of Apple on Robinhood");
  expect(buy).toEqual({ side: "Buy", symbol: "AAPL", unit: "dollars", quantity: "100" });
  expect(estimate(buy)).toBe("0.5");
  const sell = readTrade("sell 2.5 shares of TSLA");
  expect(sell).toEqual({ side: "Sell", symbol: "TSLA", unit: "shares", quantity: "2.5" });
  expect(estimate(sell)).toBe("$621.25");
  expect(readTrade("Sell two shares of Tesla on Robinhood")).toMatchObject({ quantity: "2", unit: "shares" });
});

test("incomplete and ambiguous orders leave the relevant fields empty", () => {
  expect(readTrade("trade stocks")).toMatchObject({ symbol: "", side: "", quantity: null });
  expect(readTrade("buy 1 share of Tesla or Apple").symbol).toBe("");
  expect(readTrade("buy 10 shares of XYZ").symbol).toBe("");
  expect(readTrade("sell -2 shares of Apple").quantity).toBeNull();
  expect(readTrade("buy $100.123 of MSFT").quantity).toBeNull();
  expect(readTrade("sell 2 or 3 shares of NVDA").quantity).toBeNull();
  expect(readTrade("buy $50 shares of Apple").quantity).toBeNull();
  expect(readTrade("buy twenty two shares of Apple").quantity).toBeNull();
});

test("a trade moves its value in dollars, whichever unit it is in", () => {
  const item = { id: "TSLA", label: "Tesla" };
  expect(tradeEffects({ side: "Sell", symbol: "TSLA", unit: "shares", quantity: "2.5" })).toEqual({ money: { amount: 621.25, currency: "USD" }, item });
  expect(tradeEffects({ side: "Buy", symbol: "TSLA", unit: "dollars", quantity: "100" })).toEqual({ money: { amount: 100, currency: "USD" }, item });
  expect(() => tradeEffects({ side: "Buy", symbol: "XYZ", unit: "shares", quantity: "1" })).toThrow("cannot be read");
});
