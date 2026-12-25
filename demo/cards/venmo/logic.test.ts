import { expect, test } from "vitest";
import { dollars, paymentEffects, readPayment } from "./logic";

test("payments accept the recipient on either side of the amount", () => {
  expect(readPayment("venmo Alex $35 for dinner")).toEqual({ recipient: "Alex", amount: "35", note: "dinner" });
  expect(readPayment("send $1,200.40 to @maya-22 via Venmo")).toEqual({ recipient: "@maya-22", amount: "1200.40", note: "" });
  expect(readPayment("pay Sam 12 dollars")).toEqual({ recipient: "Sam", amount: "12", note: "" });
  expect(readPayment("send money")).toMatchObject({ recipient: "", amount: null });
  expect(readPayment("pay Sam $10 or $20").amount).toBeNull();
});

test.each(["0", "-5", "4.001", "1e6", "abc", ""])("rejects invalid payments of %s", (value) => {
  expect(dollars(value)).toBeNull();
});

test("a payment spends its amount and reaches the recipient, and one that cannot be read is not described", () => {
  expect(paymentEffects({ recipient: "Alex", amount: "35.5" })).toEqual({ money: { amount: 35.5, currency: "USD" }, reaches: [{ id: "Alex", label: "Alex" }] });
  for (const amount of ["-5", "abc", 35, null]) expect(() => paymentEffects({ recipient: "Alex", amount }), String(amount)).toThrow("cannot be read");
});
