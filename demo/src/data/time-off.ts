import { isJsonObject, type JsonValue } from "genui-kit";
import type { Holiday, Out, TimeOffContext } from "../../cards/time-off/logic";
import { people } from "./people";

const DAYS_LEFT = 12;
const EARLIEST_OFFSET_MS = 12 * 3_600_000;

const nameOf = (id: string) => people.find((person) => person.id === id)?.label ?? id;

const holidaysOf = (year: number): Holiday[] => [
  { date: `${String(year)}-01-01`, name: "New Year's Day" },
  { date: `${String(year)}-12-25`, name: "Christmas Day" },
];

const teamOutIn = (year: number): Out[] => [
  { label: nameOf("dana-lee"), from: `${String(year)}-12-22`, to: `${String(year)}-12-24` },
  { label: nameOf("priya-shah"), from: `${String(year)}-12-28`, to: `${String(year + 1)}-01-08` },
];

export function timeOffContext(query: JsonValue, now: Date): TimeOffContext | null {
  if (!isJsonObject(query)) return null;
  const { year } = query;
  if (year !== null && !(typeof year === "number" && Number.isInteger(year))) return null;
  const today = new Date(now.getTime() - EARLIEST_OFFSET_MS).toISOString().slice(0, 10);
  const asked = year ?? Number(today.slice(0, 4));
  return { today, daysLeft: DAYS_LEFT, holidays: [...holidaysOf(asked), ...holidaysOf(asked + 1)], teamOut: teamOutIn(asked) };
}
