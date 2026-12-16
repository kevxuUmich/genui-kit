import { expect, test } from "vitest";
import { fixture } from "../../cards/time-off/fixture";
import { timeOffContext } from "./time-off";

const NOW = new Date("2026-12-16T18:00:00Z");

test("the binding answers the year asked for and the next, with the days left and two teammates out", () => {
  const context = timeOffContext({ year: 2026 }, NOW);
  expect(context?.today).toBe("2026-12-16");
  expect(context?.daysLeft).toBe(12);
  expect(context?.holidays).toEqual([
    { date: "2026-01-01", name: "New Year's Day" },
    { date: "2026-12-25", name: "Christmas Day" },
    { date: "2027-01-01", name: "New Year's Day" },
    { date: "2027-12-25", name: "Christmas Day" },
  ]);
  expect(context?.teamOut.map((out) => out.label)).toEqual(["Dana Lee", "Priya Shah"]);
});

test("before there is a From, it answers this year", () => {
  expect(timeOffContext({ year: null }, NOW)?.holidays[0]).toEqual({ date: "2026-01-01", name: "New Year's Day" });
});

test("today is the earliest date anywhere on Earth, so no one's own today is already past", () => {
  expect(timeOffContext({ year: null }, new Date("2026-12-17T03:00:00Z"))?.today).toBe("2026-12-16");
});

test("a query that is not a year is answered with nothing", () => {
  expect(timeOffContext({ year: "2026" }, NOW)).toBeNull();
  expect(timeOffContext(null, NOW)).toBeNull();
});

test("the card's fixture is what the binding answers", () => {
  expect(fixture.context).toEqual(timeOffContext({ year: 2026 }, NOW));
});
