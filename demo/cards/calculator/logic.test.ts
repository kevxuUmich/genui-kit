import { expect, test } from "vitest";
import { calculate, readCalculation } from "./logic";

test("calculator respects precedence, grouped negatives and decimal percentages", () => {
  expect(calculate("2 + 3 × 4")).toBe(14);
  expect(calculate("−(7 + 5) ÷ 3")).toBe(-4);
  expect(calculate("0.1 + 0.2")).toBe(0.3);
  expect(calculate("1 - 1")).toBe(0);
  expect(readCalculation("What's 18% of $245?")).toEqual({ expression: "18% × 245", result: 44.1 });
  expect(readCalculation("what is 20 percent of 50").result).toBe(10);
  expect(readCalculation("divide 90 by 3").result).toBe(30);
});

test.each(["", "1 +", "1 / 0", "1/(1/0)", "2(3)", "1..2", "(3", "1e999", "alert(1)", "+".repeat(1000)])("no result for %s", (text) => {
  expect(calculate(text)).toBeNull();
});
