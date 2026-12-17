import { expect, test } from "vitest";
import {
  contextFor,
  daysBetween,
  describe,
  follow,
  monthsOf,
  outOn,
  rangeOf,
  skipsText,
  step,
  sweep,
  timeOffQuery,
  usesText,
  weeksOf,
  workDays,
  type Holiday,
  type TimeOffContext,
} from "./logic";

const holidays: Holiday[] = [
  { date: "2026-12-25", name: "Christmas Day" },
  { date: "2027-01-01", name: "New Year's Day" },
];
const teamOut = [
  { label: "Dana Lee", from: "2026-12-22", to: "2026-12-24" },
  { label: "Priya Shah", from: "2026-12-28", to: "2027-01-08" },
];
const context: TimeOffContext = { today: "2026-12-16", daysLeft: 12, holidays, teamOut };

test("Dec 21 to Jan 1 uses 8 work days and skips both holidays", () => {
  expect(workDays("2026-12-21", "2027-01-01", holidays)).toEqual({ days: 8, skipped: holidays });
  expect(usesText(8, 12)).toBe("Uses 8 of your 12 days");
  expect(skipsText(holidays)).toBe("Skips Christmas Day and New Year's Day");
});

test("a weekend uses no days", () => {
  expect(workDays("2026-12-26", "2026-12-27", holidays)).toEqual({ days: 0, skipped: [] });
  expect(usesText(0, 12)).toBe("Uses none of your 12 days");
  expect(skipsText([])).toBe("");
});

test("more days than are left says how many more", () => {
  expect(usesText(14, 12)).toBe("Uses 14 days, 2 more than you have");
  expect(usesText(1, 1)).toBe("Uses 1 of your 1 day");
});

test("a sweep orders its ends, and an edge moved past the other carries it", () => {
  expect(sweep("2026-12-24", "2026-12-21")).toEqual({ from: "2026-12-21", to: "2026-12-24" });
  expect(sweep("2026-12-21", "2026-12-24")).toEqual({ from: "2026-12-21", to: "2026-12-24" });
  const range = { from: "2026-12-21", to: "2026-12-24" };
  expect(step(range, "to", 1)).toEqual({ from: "2026-12-21", to: "2026-12-25" });
  expect(step(range, "from", 7)).toEqual({ from: "2026-12-28", to: "2026-12-28" });
  expect(step(range, "to", -7)).toEqual({ from: "2026-12-17", to: "2026-12-17" });
});

test("no edge moves before today", () => {
  const range = { from: "2026-12-17", to: "2026-12-18" };
  expect(step(range, "from", -7, "2026-12-16")).toEqual({ from: "2026-12-16", to: "2026-12-18" });
  expect(step(range, "to", -7, "2026-12-16")).toEqual({ from: "2026-12-16", to: "2026-12-16" });
  expect(step(range, "from", -1, "2026-12-17")).toEqual(range);
});

test("the months of a range across the new year are December and January", () => {
  expect(monthsOf("2026-12-21", "2027-01-01")).toEqual(["2026-12", "2027-01"]);
  expect(monthsOf("2026-12-21", "2026-12-24")).toEqual(["2026-12"]);
});

test("a change is announced with the days it uses", () => {
  const fields = { from: "2026-12-21", to: "2027-01-01" };
  expect(describe({ to: "2026-12-24" }, fields, context)).toBe("Monday, December 21 to Thursday, December 24. Uses 4 of your 12 days.");
  expect(describe({ from: "2026-12-28", to: "2026-12-28" }, fields, context)).toBe("Monday, December 28. Uses 1 of your 12 days.");
  expect(describe({ to: "2026-12-24" }, fields)).toBe("Monday, December 21 to Thursday, December 24.");
  expect(describe({ note: "Family" }, fields, context)).toBe("");
});

test("the context is asked for by the year of From, and for this year before there is one", () => {
  expect(timeOffQuery({ from: "2026-12-21", to: "2027-01-01" })).toEqual({ year: 2026 });
  expect(timeOffQuery({})).toEqual({ year: null });
  expect(timeOffQuery({ from: "next week" })).toEqual({ year: null });
});

test("only a whole context is drawn", () => {
  expect(contextFor(context)).toBe(context);
  expect(contextFor({ today: "2026-12-16", daysLeft: 12 })).toBeNull();
  expect(contextFor(undefined)).toBeNull();
});

test("a range reads its fields in order, and one date is a single day", () => {
  expect(rangeOf({ from: "2026-12-21", to: "2027-01-01" })).toEqual({ from: "2026-12-21", to: "2027-01-01" });
  expect(rangeOf({ from: "2027-01-01", to: "2026-12-21" })).toEqual({ from: "2026-12-21", to: "2027-01-01" });
  expect(rangeOf({ from: "2026-12-21" })).toEqual({ from: "2026-12-21", to: "2026-12-21" });
  expect(rangeOf({ to: "2026-12-21" })).toEqual({ from: "2026-12-21", to: "2026-12-21" });
  expect(rangeOf({ from: "2026-02-30" })).toBeNull();
  expect(rangeOf({})).toBeNull();
});

test("a month is drawn as weeks from Monday", () => {
  const weeks = weeksOf("2026-12");
  expect(weeks).toHaveLength(5);
  expect(weeks[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  expect(weeks.at(-1)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
});

test("the shown months follow the edge being moved", () => {
  expect(follow("2026-12", "2027-01-01", 2)).toBe("2026-12");
  expect(follow("2026-12", "2027-01-01", 1)).toBe("2027-01");
  expect(follow("2026-12", "2027-02-03", 2)).toBe("2027-01");
  expect(follow("2027-01", "2026-12-31", 2)).toBe("2026-12");
});

test("a click places the active edge by the days between", () => {
  expect(daysBetween("2026-12-21", "2027-01-01")).toBe(11);
  expect(daysBetween("2027-01-01", "2026-12-21")).toBe(-11);
});

test("each teammate out keeps a lane of their own", () => {
  expect(outOn("2026-12-23", teamOut)).toEqual([0]);
  expect(outOn("2026-12-28", teamOut)).toEqual([1]);
  expect(outOn("2026-12-26", teamOut)).toEqual([]);
});
