import { expect, test } from "vitest";
import { dayOf, spanOf } from "../../cards/event/logic";
import { draftEvent, namedGuests } from "./event";

const draft = (text: string, now = "2026-12-15T18:00:00Z", timeZone = "America/Los_Angeles") =>
  draftEvent(text, { now: new Date(now), timeZone, locale: "en-US" });

test("offline suggestions require an exact guest name and keep ambiguous names for lookup", () => {
  expect(namedGuests("schedule a meeting with Dana and Sam Rivera about hiring")).toEqual(["dana", "sam rivera"]);
  expect(namedGuests("schedule a meeting with Sam Jones")).toEqual([]);
  expect(namedGuests("schedule a meeting about Sam")).toEqual([]);
});

test("a bare meeting shows a future opening and offers the writer only the next two weeks", () => {
  const meeting = draft("schedule a meeting");
  expect(meeting.fields).toMatchObject({
    title: "Meeting",
    start: { dateTime: "2026-12-15T12:00", timeZone: "America/Los_Angeles", suggested: true },
    end: { dateTime: "2026-12-15T13:00" },
  });
  const options = Object.values(meeting.choice?.options ?? {});
  expect(options.length).toBeGreaterThan(7);
  for (const option of options) {
    const slot = spanOf(option);
    expect(slot && slot.start.dateTime > "2026-12-15T10:00" && dayOf(slot.end) < "2026-12-29").toBe(true);
  }
});

test("a late Friday rolls into next week, skipping known conflicts and preserving duration", () => {
  const friday = "2026-12-19T01:00:00Z";
  expect(draft("schedule a meeting", friday).fields).toMatchObject({ start: { dateTime: "2026-12-21T09:00" } });
  expect(draft("schedule a 30 minute meeting with Sam", friday).fields).toMatchObject({
    title: "Meeting with Sam", start: { dateTime: "2026-12-21T09:00" }, end: { dateTime: "2026-12-21T09:30" },
  });
  expect(draft("schedule a meeting with Sam", friday).fields).toMatchObject({ start: { dateTime: "2026-12-21T11:00" } });
});

test("the local clock and timing cues narrow the choices, and explicit times are never up for a vote", () => {
  const next = draft("schedule a meeting next week", "2026-12-20T19:00:00Z", "Asia/Tokyo");
  expect(next.fields).toMatchObject({ start: { dateTime: "2026-12-28T09:00", timeZone: "Asia/Tokyo" } });
  expect(draft("schedule a meeting tomorrow afternoon").fields).toMatchObject({ start: { dateTime: "2026-12-16T13:00" } });
  const fixed = draft("schedule a meeting about hiring tomorrow at 3");
  expect(fixed.choice).toBeUndefined();
  expect(fixed.fields.title).toBe("Hiring");
  expect(fixed.fields.start).toEqual({ dateTime: "2026-12-16T15:00", timeZone: "America/Los_Angeles" });
  expect(draft("schedule a meeting today at 8 am").fields).not.toHaveProperty("start");
});
