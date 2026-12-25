import type { Candidate } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import {
  T0,
  T1,
  clashText,
  clashes,
  contextFor,
  describe,
  eventEffects,
  eventQuery,
  isEventTime,
  keyMove,
  moveBy,
  onDay,
  overlaps,
  peopleOf,
  placed,
  pulled,
  rangeText,
  reach,
  resizeBy,
  snap,
  toDay,
  weekOf,
  windowOf,
  type EventContext,
  type EventTime,
} from "./logic";

const ZONE = "America/New_York";
const FRI = "2026-12-18";
const at = (hm: string, day = FRI): EventTime => ({ dateTime: `${day}T${hm}`, timeZone: ZONE });
const span = (from: string, to: string, day = FRI) => ({ start: at(from, day), end: at(to, day) });
const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
const sam: Candidate = { id: "sam-rivera", label: "Sam Rivera", detail: "sam.rivera@company.example", value: "sam.rivera@company.example" };
const maya: Candidate = { id: "maya-chen", label: "Maya Chen", detail: "maya.chen@company.example", value: "maya.chen@company.example" };

function withBusy(from: string, to: string, title: string | null = null): EventContext {
  const busy = [{ day: FRI, start: minutes(from), end: minutes(to), title }];
  return {
    week: "2026-12-14",
    timeZone: ZONE,
    people: [
      { id: "you", label: "You", busy: title === null ? [] : busy },
      { id: "sam-rivera", label: "Sam Rivera", busy: title === null ? busy : [] },
    ],
  };
}

test("drags snap to 15 minutes and stay inside nine to five, keeping the length", () => {
  expect(moveBy(span("10:00", "11:00"), 422)).toEqual(span("16:00", "17:00"));
  expect(moveBy(span("10:00", "11:00"), -300)).toEqual(span("09:00", "10:00"));
  expect(moveBy(span("10:00", "11:00"), 7)).toEqual(span("10:00", "11:00"));
  expect(moveBy(span("10:00", "11:00"), 8)).toEqual(span("10:15", "11:15"));
  expect(moveBy(span("10:50", "11:20"), 15)).toEqual(span("11:00", "11:30"));
  expect(snap(22)).toBe(15);
});

test("an event is never shorter than 15 minutes, and its end stays inside the day", () => {
  expect(resizeBy(span("10:00", "10:30"), -60)).toEqual(span("10:00", "10:15"));
  expect(resizeBy(span("10:00", "11:00"), 22)).toEqual(span("10:00", "11:15"));
  expect(resizeBy(span("10:00", "11:00"), 600)).toEqual(span("10:00", "17:00"));
});

test("an event outside nine to five widens the day to hold it, and moves inside that", () => {
  expect(windowOf(span("12:00", "13:00"))).toEqual({ from: 540, to: 1020 });
  expect(windowOf(span("19:00", "20:30"))).toEqual({ from: 540, to: 1260 });
  expect(windowOf(span("07:30", "08:00"))).toEqual({ from: 420, to: 1020 });
  expect(moveBy(span("19:00", "20:00"), -15, windowOf(span("19:00", "20:00")))).toEqual(span("18:45", "19:45"));
});

test("a clash is an overlap, and touching edges are not one", () => {
  expect(clashText(span("12:00", "13:00"), withBusy("13:00", "14:00"))).toBe("Both free");
  expect(clashText(span("12:00", "13:30"), withBusy("13:00", "14:00", "Demo"))).toBe("Overlaps Demo");
  expect(clashText(span("12:00", "13:30"), withBusy("13:00", "14:00"))).toBe("Overlaps Sam's busy time");
  expect(clashes(span("12:00", "13:30"), withBusy("13:00", "14:00"))).toEqual([{ person: "sam-rivera", title: null }]);
  expect(clashes(span("12:00", "13:30", "2026-12-17"), withBusy("13:00", "14:00"))).toEqual([]);
  expect(overlaps(span("12:00", "13:00"), { day: FRI, start: 780, end: 840, title: null })).toBe(false);
  expect(overlaps(span("12:30", "13:30"), { day: FRI, start: 780, end: 840, title: null })).toBe(true);
});

test("several clashes are listed once each, the person's own by title", () => {
  const context = withBusy("13:00", "14:00", "Demo");
  const both: EventContext = {
    ...context,
    people: [
      context.people[0] ?? { id: "you", label: "You", busy: [] },
      { id: "sam-rivera", label: "Sam Rivera", busy: [{ day: FRI, start: 780, end: 810, title: null }, { day: FRI, start: 815, end: 840, title: null }] },
    ],
  };
  expect(clashText(span("12:30", "14:00"), both)).toBe("Overlaps Demo and Sam's busy time");
  expect(clashText(span("12:00", "13:00"), { ...context, people: [{ id: "you", label: "You", busy: [] }] })).toBe("Free");
});

test("an event moved across 2027-03-14 keeps its wall-clock times", () => {
  expect(onDay({ dateTime: "2027-03-12T12:00", timeZone: ZONE }, "2027-03-15")).toEqual({ dateTime: "2027-03-15T12:00", timeZone: ZONE });
  expect(toDay(span("12:00", "13:30", "2027-03-12"), "2027-03-15")).toEqual(span("12:00", "13:30", "2027-03-15"));
  expect(toDay({ start: at("23:30"), end: at("00:30", "2026-12-19") }, "2026-12-21")).toEqual({ start: at("23:30", "2026-12-21"), end: at("00:30", "2026-12-22") });
});

test("the context query changes with the week or the guests, never with a move inside the week", () => {
  const query = eventQuery({ title: "Lunch with Sam", start: at("12:00"), end: at("13:00"), guests: [sam] });
  expect(query).toEqual({ week: "2026-12-14", timeZone: ZONE, guests: ["sam-rivera"] });
  expect(eventQuery({ start: at("09:00", "2026-12-14"), guests: [sam] })).toEqual(query);
  expect(eventQuery({ start: at("16:45", "2026-12-20"), guests: [sam] })).toEqual(query);
  expect(eventQuery({ start: at("12:00", "2026-12-21"), guests: [sam] })).toEqual({ week: "2026-12-21", timeZone: ZONE, guests: ["sam-rivera"] });
  expect(eventQuery({ start: at("12:00"), guests: [sam, maya] })).toEqual({ week: "2026-12-14", timeZone: ZONE, guests: ["sam-rivera", "maya-chen"] });
  expect(eventQuery({ title: "Lunch" })).toBeNull();
  expect(eventQuery({ start: "friday at noon" })).toBeNull();
  expect(weekOf("2026-12-20")).toBe("2026-12-14");
  expect(weekOf("2026-12-14")).toBe("2026-12-14");
});

test("a context for another week or zone is not drawn", () => {
  const fields = { start: at("12:00"), end: at("13:00"), guests: [sam] };
  const context = withBusy("13:00", "14:00");
  expect(contextFor(fields, context)).toEqual(context);
  expect(contextFor({ ...fields, start: at("12:00", "2026-12-21") }, context)).toBeNull();
  expect(contextFor(fields, { ...context, timeZone: "Asia/Tokyo" })).toBeNull();
  expect(contextFor(fields, { week: "2026-12-14" })).toBeNull();
  expect(contextFor(fields, undefined)).toBeNull();
});

test("a move is announced with its new day and times, and with the clash once the calendars are in", () => {
  const fields = { title: "Lunch with Sam", start: at("12:00"), end: at("13:00"), guests: [sam] };
  expect(describe(span("12:30", "13:30", "2026-12-17"), fields)).toBe("Thursday, December 17, 12:30 to 1:30 PM");
  expect(describe(span("13:00", "14:00"), fields, withBusy("13:30", "14:30"))).toBe("Friday, December 18, 1 to 2 PM. Overlaps Sam's busy time.");
  expect(describe(span("11:30", "12:30"), fields, withBusy("13:30", "14:30"))).toBe("Friday, December 18, 11:30 AM to 12:30 PM. Both free.");
  expect(describe({ title: "Lunch" }, fields)).toBe("");
});

test("times read the way a calendar writes them", () => {
  expect(rangeText(span("12:00", "13:00"))).toBe("12 – 1 PM");
  expect(rangeText(span("09:30", "10:15"))).toBe("9:30 – 10:15 AM");
  expect(rangeText(span("11:30", "12:30"))).toBe("11:30 AM – 12:30 PM");
  expect(rangeText({ start: at("23:30"), end: at("00:30", "2026-12-19") })).toBe("11:30 PM – 12:30 AM");
});

test("an event time is a wall-clock time and a zone", () => {
  expect(isEventTime(at("12:00"))).toBe(true);
  expect(isEventTime({ dateTime: "2026-12-18T12:00:00Z", timeZone: ZONE })).toBe(false);
  expect(isEventTime({ dateTime: "2026-12-18T12:00" })).toBe(false);
  expect(isEventTime("2026-12-18T12:00")).toBe(false);
  expect(isEventTime(undefined)).toBe(false);
});

test("keys move the event: Up and Down by 15 minutes, with Shift its length, Left and Right a day", () => {
  const hours = { from: T0, to: T1 };
  expect(keyMove("ArrowDown", false, span("12:00", "13:00"), hours)).toEqual(span("12:15", "13:15"));
  expect(keyMove("ArrowUp", true, span("12:00", "13:00"), hours)).toEqual(span("12:00", "12:45"));
  expect(keyMove("ArrowLeft", false, span("12:00", "13:00"), hours)).toEqual(span("12:00", "13:00", "2026-12-17"));
  expect(keyMove("ArrowRight", false, span("12:00", "13:00", "2026-12-20"), hours)).toEqual(span("12:00", "13:00", "2026-12-21"));
  expect(keyMove("Enter", false, span("12:00", "13:00"), hours)).toBeNull();
});

test("the lanes follow the event's guests, a guest the calendars have not answered for yet with none", () => {
  const fields = { start: at("12:00"), end: at("13:00"), guests: [sam, maya] };
  const lanes = contextFor(fields, withBusy("13:00", "14:00"))?.people.map((person) => [person.id, person.busy.length]);
  expect(lanes).toEqual([["you", 0], ["sam-rivera", 1], ["maya-chen", 0]]);
  expect(contextFor({ ...fields, guests: [] }, withBusy("13:00", "14:00"))?.people.map((person) => person.id)).toEqual(["you"]);
});

test("the lanes are the person and each guest, with their busy times once the calendars are in", () => {
  const fields = { start: at("12:00"), end: at("13:00"), guests: [sam] };
  expect(peopleOf(fields, null).map((person) => [person.id, person.busy.length])).toEqual([["you", 0], ["sam-rivera", 0]]);
  expect(peopleOf(fields, withBusy("13:00", "14:00")).map((person) => [person.id, person.busy.length])).toEqual([["you", 0], ["sam-rivera", 1]]);
});

test("a drag lands on the 15-minute slot under it, inside the day and the week", () => {
  const hours = { from: T0, to: T1 };
  expect(pulled(span("12:00", "13:00"), { mode: "move", minutes: 37, days: 0 }, hours)).toEqual(span("12:30", "13:30"));
  expect(pulled(span("12:00", "13:00"), { mode: "move", minutes: 4, days: -1.2 }, hours)).toEqual(span("12:00", "13:00", "2026-12-17"));
  expect(pulled(span("12:00", "13:00"), { mode: "move", minutes: 0, days: 9 }, hours)).toEqual(span("12:00", "13:00", "2026-12-20"));
  expect(pulled(span("12:00", "13:00"), { mode: "resize", minutes: -200, days: 3 }, hours)).toEqual(span("12:00", "12:15"));
  expect(pulled(span("10:50", "11:20"), { mode: "move", minutes: 5, days: 1 }, hours)).toEqual(span("10:50", "11:20", "2026-12-19"));
  expect(reach(span("12:00", "13:00"), { mode: "move", minutes: 500, days: -9 }, hours)).toEqual({ mode: "move", minutes: 240, days: -4 });
  expect(reach(span("12:00", "13:00"), { mode: "resize", minutes: -500, days: 2 }, hours)).toEqual({ mode: "resize", minutes: -45, days: 0 });
});

test("a click on the timeline starts the event at the 15-minute slot under it, keeping its length", () => {
  const hours = { from: T0, to: T1 };
  expect(placed(span("12:00", "13:00"), 14 * 60 + 40, FRI, hours)).toEqual(span("14:30", "15:30"));
  expect(placed(span("12:00", "13:00"), 16 * 60 + 50, "2026-12-15", hours)).toEqual(span("16:00", "17:00", "2026-12-15"));
});

test("an event reaches its guests, and nobody when it has none", () => {
  expect(eventEffects({ guests: [sam] })).toEqual({ reaches: [{ id: "sam-rivera", label: "Sam Rivera" }] });
  expect(eventEffects({ title: "Focus time" })).toEqual({ reaches: [] });
});
