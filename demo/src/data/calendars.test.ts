import { expect, test } from "vitest";
import { fixture } from "../../cards/event/fixture";
import { calendarContext } from "./calendars";
import { people } from "./people";

const QUERY = { week: "2026-12-14", timeZone: "America/New_York", guests: ["sam-rivera"] };

test("the person's calendar comes first, then each guest's, for the week asked about", () => {
  const context = calendarContext(QUERY);
  expect(context?.week).toBe("2026-12-14");
  expect(context?.timeZone).toBe("America/New_York");
  expect(context?.people.map((person) => person.label)).toEqual(["You", "Sam Rivera"]);
  const days = context?.people.flatMap((person) => person.busy.map((busy) => busy.day)) ?? [];
  expect(days.length).toBeGreaterThan(0);
  expect(days.every((day) => day >= "2026-12-14" && day <= "2026-12-20")).toBe(true);
});

test("a guest's busy time carries no title", () => {
  const [you, guest] = calendarContext(QUERY)?.people ?? [];
  expect(you?.busy.every((busy) => typeof busy.title === "string")).toBe(true);
  expect(guest?.busy.length).toBeGreaterThan(0);
  expect(guest?.busy.every((busy) => busy.title === null)).toBe(true);
});

test("lunch with Sam on Friday at noon is free for both, as the suggestion shows", () => {
  const people = calendarContext(QUERY)?.people ?? [];
  const friday = people.flatMap((person) => person.busy.filter((busy) => busy.day === "2026-12-18"));
  expect(friday.some((busy) => busy.start < 780 && busy.end > 720)).toBe(false);
  expect(friday.some((busy) => busy.start < 840 && busy.end > 780)).toBe(true);
});

test("an unknown guest is left out, and a query that is not a week is answered with null", () => {
  expect(calendarContext({ ...QUERY, guests: ["sam-rivera", "nobody"] })?.people.map((person) => person.id)).toEqual(["you", "sam-rivera"]);
  expect(calendarContext({ ...QUERY, week: "next week" })).toBeNull();
  expect(calendarContext({ week: "2026-12-14" })).toBeNull();
  expect(calendarContext(null)).toBeNull();
});

test("a week asked about by any of its days is answered from its Monday", () => {
  expect(calendarContext({ ...QUERY, week: "2026-12-17" })?.week).toBe("2026-12-14");
});

test("the event card's fixture is what the calendars and contacts answer for it", () => {
  expect(fixture.context).toEqual(calendarContext(QUERY));
  expect(fixture.fields.guests).toEqual(people.filter((person) => person.id === "sam-rivera"));
});
