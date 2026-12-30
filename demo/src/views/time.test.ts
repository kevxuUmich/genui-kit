import { expect, test } from "vitest";
import { gapOf, minutesOf, totalOf } from "./time";

test.each([
  ["25 min", 25], ["30 minutes", 30], ["1 h 30 min", 90], ["1.5 hr", 90], ["1,5 h", 90], ["2 hours", 120], ["2 horas", 120], ["45 sec", 0.75], ["5min", 5],
  ["overnight", null], ["5 to 10 min", null], ["about 10 min", null], ["3 days", null], ["2 semanas", null], ["10", null], ["", null],
])("%s reads as %s minutes", (text, minutes) => {
  expect(minutesOf(text)).toBe(minutes);
});

test.each([[73, "1 h 13 min"], [60, "1 h"], [45, "45 min"], [0.5, "1 min"], [119.8, "2 h"]])("%s minutes in all is said as %s", (minutes, said) => {
  expect(totalOf(minutes)).toBe(said);
});

test.each([
  ["1997", "2012", "15 years"], ["2021", "2022", "1 year"],
  ["1957", "1957", ""], ["May 1921", "1980", ""], ["1914 to 1918", "1939", ""], ["2000s onward", "2020", ""], ["300 BC", "1200", ""],
])("from %s to %s is %j", (from, to, gap) => {
  expect(gapOf(from, to)).toBe(gap);
});
