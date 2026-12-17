import type { Busy, EventContext, EventFields } from "./logic";

const ZONE = "America/New_York";
const at = (hours: number, minutes = 0) => hours * 60 + minutes;
const busy = (date: number, start: number, end: number, title: string | null = null): Busy => ({ day: `2026-12-${String(date)}`, start, end, title });

export const fixture: { fields: EventFields; context: EventContext | undefined } = {
  fields: {
    title: "Lunch with Sam",
    start: { dateTime: "2026-12-18T12:00", timeZone: ZONE },
    end: { dateTime: "2026-12-18T13:00", timeZone: ZONE },
    guests: [{ id: "sam-rivera", label: "Sam Rivera", detail: "sam.rivera@company.example", value: "sam.rivera@company.example" }],
  },
  context: {
    week: "2026-12-14",
    timeZone: ZONE,
    people: [
      {
        id: "you",
        label: "You",
        busy: [
          ...[14, 15, 16, 17, 18].map((date) => busy(date, at(10), at(10, 15), "Standup")),
          busy(14, at(13), at(13, 30), "1:1 with Maya"),
          busy(15, at(11), at(12), "Planning"),
          busy(16, at(15), at(16), "Interview"),
          busy(17, at(14), at(15), "Design review"),
          busy(18, at(14), at(15), "Demo"),
        ],
      },
      {
        id: "sam-rivera",
        label: "Sam Rivera",
        busy: [
          busy(14, at(9, 30), at(11)),
          busy(15, at(12), at(13)),
          busy(15, at(15, 30), at(16, 30)),
          busy(16, at(9), at(10)),
          busy(16, at(11, 30), at(12, 30)),
          busy(17, at(10), at(11, 30)),
          busy(18, at(9, 30), at(11)),
          busy(18, at(13, 30), at(14, 30)),
        ],
      },
    ],
  },
};
