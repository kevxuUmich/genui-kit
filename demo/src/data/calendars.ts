import { isJsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";
import { addDays, weekOf, YOU, type Busy, type EventContext, type Person } from "../../cards/event/logic";
import { people } from "./people";

type Query = { week: string; timeZone: string; guests: string[] };
type Slot = { weekday: number; start: number; end: number; title?: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/u;
const at = (hours: number, minutes = 0) => hours * 60 + minutes;
const slot = (weekday: number, start: number, end: number, title?: string): Slot => (title === undefined ? { weekday, start, end } : { weekday, start, end, title });

const YOURS: Slot[] = [
  ...[1, 2, 3, 4, 5].map((weekday) => slot(weekday, at(10), at(10, 15), "Standup")),
  slot(1, at(13), at(13, 30), "1:1 with Maya"),
  slot(2, at(11), at(12), "Planning"),
  slot(3, at(15), at(16), "Interview"),
  slot(4, at(14), at(15), "Design review"),
  slot(5, at(14), at(15), "Demo"),
];

const GUESTS: Record<string, Slot[]> = {
  "sam-rivera": [slot(1, at(9, 30), at(11)), slot(2, at(12), at(13)), slot(2, at(15, 30), at(16, 30)), slot(3, at(9), at(10)), slot(3, at(11, 30), at(12, 30)), slot(4, at(10), at(11, 30)), slot(5, at(9, 30), at(11)), slot(5, at(13, 30), at(14, 30))],
  "dana-lee": [slot(1, at(10), at(11, 30)), slot(2, at(9), at(10, 30)), slot(3, at(13), at(14)), slot(4, at(11, 30), at(12, 30)), slot(4, at(15), at(16)), slot(5, at(10), at(11))],
  "dana-ortiz": [slot(1, at(14), at(15, 30)), slot(2, at(10), at(11)), slot(3, at(10, 30), at(12)), slot(4, at(9), at(10)), slot(5, at(12), at(13))],
  "maya-chen": [slot(1, at(13), at(13, 30)), slot(2, at(14), at(15)), slot(3, at(11), at(12, 30)), slot(4, at(13), at(14)), slot(5, at(11), at(12))],
  "priya-shah": [slot(1, at(11, 30), at(13)), slot(2, at(15), at(16, 30)), slot(3, at(9), at(10, 30)), slot(4, at(12), at(13)), slot(5, at(15), at(16))],
};

function isQuery(value: JsonValue): value is Query {
  return isJsonObject(value) && typeof value.week === "string" && DATE.test(value.week) && typeof value.timeZone === "string" && Array.isArray(value.guests) && value.guests.every((guest) => typeof guest === "string");
}

const busyIn = (week: string, slots: Slot[]): Busy[] => slots.map(({ weekday, start, end, title }) => ({ day: addDays(week, weekday - 1), start, end, title: title ?? null }));

export function calendarContext(query: JsonValue): EventContext | null {
  if (!isQuery(query)) return null;
  const week = weekOf(query.week);
  const guests = query.guests.flatMap((id): Person[] => {
    const person = people.find((each) => each.id === id);
    return person ? [{ id, label: person.label, busy: busyIn(week, GUESTS[id] ?? []).map((busy) => ({ ...busy, title: null })) }] : [];
  });
  return { week, timeZone: query.timeZone, people: [{ id: YOU, label: "You", busy: busyIn(week, YOURS) }, ...guests] };
}
