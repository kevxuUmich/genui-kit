import { expect, test } from "vitest";
import { readIssue } from "./issue";
import { readRange } from "./range";
import { readTiming } from "./times";

const at = (iso: string, timeZone = "America/Los_Angeles") => ({ now: new Date(iso), timeZone, locale: "en-US" });
const readTimes = (text: string, ctx: ReturnType<typeof at>) => readTiming(text, ctx).times;
const startOf = (text: string, iso: string, timeZone?: string) => readTimes(text, at(iso, timeZone))?.start.dateTime;
const TUESDAY = "2026-12-15T18:00:00Z";
const inLA = (dateTime: string) => ({ dateTime, timeZone: "America/Los_Angeles" });

test("friday at noon is noon where the visitor is", () => {
  expect(readTimes("lunch with sam friday at noon", at(TUESDAY))).toEqual({ start: inLA("2026-12-18T12:00"), end: inLA("2026-12-18T13:00") });
});

test("the same instant is a different friday in Tokyo", () => {
  expect(startOf("friday at noon", "2026-12-18T16:00:00Z")).toBe("2026-12-18T12:00");
  expect(startOf("friday at noon", "2026-12-18T16:00:00Z", "Asia/Tokyo")).toBe("2026-12-25T12:00");
});

test("a monday across the daylight-saving change keeps its wall-clock time", () => {
  expect(startOf("lunch monday at noon", "2027-03-12T17:00:00Z", "America/New_York")).toBe("2027-03-15T12:00");
});

test("friday typed on a friday afternoon is a week out", () => {
  expect(startOf("friday at noon", "2026-12-18T23:00:00Z")).toBe("2026-12-25T12:00");
});

test("tomorrow at 3, typed at 23:50, is the next afternoon", () => {
  expect(startOf("tomorrow at 3", "2026-12-16T07:50:00Z")).toBe("2026-12-16T15:00");
});

test("a length sets the end, and an hour is the default", () => {
  expect(readTimes("an hour with maya tomorrow at 3", at(TUESDAY))).toEqual({ start: inLA("2026-12-16T15:00"), end: inLA("2026-12-16T16:00") });
  expect(readTimes("30 min with priya monday at 10", at(TUESDAY))).toEqual({ start: inLA("2026-12-21T10:00"), end: inLA("2026-12-21T10:30") });
  expect(readTimes("planning friday from 2 to 4", at(TUESDAY))).toEqual({ start: inLA("2026-12-18T14:00"), end: inLA("2026-12-18T16:00") });
});

test("am and pm are read as written, never as a length", () => {
  expect(readTimes("call tomorrow at 3 am", at(TUESDAY))).toEqual({ start: inLA("2026-12-16T03:00"), end: inLA("2026-12-16T04:00") });
  expect(readTimes("call tomorrow at 10 am", at(TUESDAY))).toEqual({ start: inLA("2026-12-16T10:00"), end: inLA("2026-12-16T11:00") });
  expect(readTimes("call tomorrow at 3 pm", at(TUESDAY))).toEqual({ start: inLA("2026-12-16T15:00"), end: inLA("2026-12-16T16:00") });
});

test("a time with no date is the next time it comes round", () => {
  expect(startOf("call at 11", TUESDAY)).toBe("2026-12-15T11:00");
  expect(startOf("standup at 9:30 for 15 minutes", TUESDAY)).toBe("2026-12-16T09:30");
});

test("the parser distinguishes a day from a request that needs a suggested day", () => {
  expect(startOf("lunch with sam friday", TUESDAY)).toBe("2026-12-18T12:00");
  expect(startOf("review with dana friday", TUESDAY)).toBe("2026-12-18T09:00");
  expect(readTimes("coffee with dana", at(TUESDAY))).toBeNull();
});

test("a range across the new year ends in the new year", () => {
  expect(readRange("out dec 21 through jan 1", at(TUESDAY))).toEqual({ from: "2026-12-21", to: "2027-01-01" });
});

test("a past date moves forward a year", () => {
  expect(readRange("out dec 21 through jan 1", at("2026-12-22T18:00:00Z"))).toEqual({ from: "2027-12-21", to: "2028-01-01" });
});

test("one day is a range of one day, and no date is nothing", () => {
  expect(readRange("take friday off", at(TUESDAY))).toEqual({ from: "2026-12-18", to: "2026-12-18" });
  expect(readRange("i need some time off", at(TUESDAY))).toEqual({});
});

test("priority words set the issue's priority", () => {
  expect(readIssue("dana should fix the login redirect, high priority")).toEqual({ priority: "high", status: "todo", position: 0 });
  expect(readIssue("the export button is broken, urgent")).toEqual({ priority: "urgent", status: "todo", position: 0 });
  expect(readIssue("tidy the settings copy, low priority")).toEqual({ priority: "low", status: "todo", position: 0 });
  expect(readIssue("add dark mode to settings")).toEqual({ status: "todo", position: 0 });
});
