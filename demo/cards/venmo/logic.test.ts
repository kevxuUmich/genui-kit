import { expect, test } from "vitest";
import { dollars, readPayment } from "./logic";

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
