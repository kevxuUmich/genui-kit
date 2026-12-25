import { expect, test } from "vitest";
import { calculate, readCalculation, spotCalculation } from "./logic";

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

test.each([
  ["12x4", "12 × 4", 48],
  ["12 X (3+1)", "12 × (3+1)", 48],
  ["1,200 * 1.5", "1200 * 1.5", 1800],
  ["1,234,567 + 1", "1234567 + 1", 1234568],
  ["245*3=", "245*3", 735],
])("%s is read the way people type it", (text, expression, result) => {
  expect(readCalculation(text)).toEqual({ expression, result });
});

test.each(["5", "245", " 1,200 ", "12.", ".5", "-7", "$24.50"])("a number alone, %s, suggests the calculator", (text) => {
  expect(spotCalculation(text)).toMatchObject({ action: "calculate", source: "offline", probabilities: { calculate: 0.55 } });
});

test.each(["245 *", "12 +", "12+7", "100-37", "90/3", "18%", "12x", "12x4", "(3 + 4) * 2", "$70 * 15%", "20% of 50", "245*3=", "what is 12/4", "1,200 * 3"])("a math sign, as in %s, opens the calculator", (text) => {
  expect(spotCalculation(text)).toMatchObject({ action: "calculate", source: "pin", probabilities: { calculate: 0.95 } });
});

test.each(["12/", "12/25", "3/4/2026", "24/7"])("%s could be a date, so it only suggests the calculator", (text) => {
  expect(spotCalculation(text)).toMatchObject({ source: "offline", probabilities: { calculate: 0.55 } });
});

test.each(["", "+", "5 emails to dana", "3-5pm standup", "12/25 lunch", "(415) 555-1234", "+1 415 555 1234", "calculate 5", "email dana"])("%s is left to the matcher and the model", (text) => {
  expect(spotCalculation(text)).toBeNull();
});
