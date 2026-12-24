import { isJsonObject, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";

export type Holiday = { date: string; name: string };
export type Out = { label: string; from: string; to: string };
export type TimeOffContext = { today: string; daysLeft: number; holidays: Holiday[]; teamOut: Out[] };
export type TimeOffFields = { from?: JsonValue; to?: JsonValue; note?: string };
export type Range = { from: string; to: string };
export type Edge = "from" | "to";

const DATE = /^\d{4}-\d{2}-\d{2}$/u;
const DAY_MS = 86_400_000;

const at = (day: string) => new Date(`${day}T00:00:00Z`);
const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
const LONG = format({ weekday: "long", month: "long", day: "numeric" });
const FULL = format({ weekday: "long", month: "long", day: "numeric", year: "numeric" });
const WEEKDAY = format({ weekday: "short" });
const MONTH_DAY = format({ month: "short", day: "numeric" });
const MONTH_YEAR = format({ month: "long", year: "numeric" });

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const date = at(value);
  return !Number.isNaN(date.getTime()) && dayOf(date) === value;
}

export const addDays = (day: string, days: number) => dayOf(new Date(at(day).getTime() + days * DAY_MS));
export const daysBetween = (from: string, to: string) => Math.round((at(to).getTime() - at(from).getTime()) / DAY_MS);
export const weekdayOf = (day: string) => (at(day).getUTCDay() + 6) % 7;
export const isWeekend = (day: string) => weekdayOf(day) >= 5;
export const monthOf = (day: string) => day.slice(0, 7);

export function addMonths(month: string, by: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by;
  return `${String(Math.floor(index / 12))}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function sweep(anchor: string, over: string): Range {
  return anchor <= over ? { from: anchor, to: over } : { from: over, to: anchor };
}

export function rangeOf({ from, to }: { from?: JsonValue; to?: JsonValue }): Range | null {
  if (isDate(from) && isDate(to)) return sweep(from, to);
  const day = isDate(from) ? from : isDate(to) ? to : null;
  return day === null ? null : { from: day, to: day };
}

export function step(range: Range, edge: Edge, days: number, today?: string): Range {
  const moved = addDays(range[edge], days);
  const landed = today !== undefined && moved < today ? today : moved;
  if (edge === "from") return { from: landed, to: landed > range.to ? landed : range.to };
  return { from: landed < range.from ? landed : range.from, to: landed };
}

export function follow(view: string, day: string, shown: number): string {
  const month = monthOf(day);
  if (month < view) return month;
  return month > addMonths(view, shown - 1) ? addMonths(month, 1 - shown) : view;
}

export function workDays(from: string, to: string, holidays: Holiday[]): { days: number; skipped: Holiday[] } {
  const skipped: Holiday[] = [];
  let days = 0;
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const holiday = holidays.find((each) => each.date === day);
    if (holiday && !isWeekend(day)) skipped.push(holiday);
    else if (!isWeekend(day)) days += 1;
  }
  return { days, skipped };
}

const count = (n: number, word: string) => `${String(n)} ${word}${n === 1 ? "" : "s"}`;

export function usesText(days: number, daysLeft: number): string {
  if (days > daysLeft) return `Uses ${count(days, "day")}, ${String(days - daysLeft)} more than you have`;
  return `Uses ${days === 0 ? "none" : String(days)} of your ${count(daysLeft, "day")}`;
}

const listText = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1) ?? ""}`);

export const skipsText = (skipped: Holiday[]) => (skipped.length === 0 ? "" : `Skips ${listText(skipped.map((holiday) => holiday.name))}`);

export function monthsOf(from: string, to: string): string[] {
  const months: string[] = [];
  for (let month = monthOf(from); month <= monthOf(to); month = addMonths(month, 1)) months.push(month);
  return months;
}

export function weeksOf(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const days: (string | null)[] = Array.from({ length: weekdayOf(first) }, () => null);
  for (let day = first; monthOf(day) === month; day = addDays(day, 1)) days.push(day);
  while (days.length % 7 !== 0) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));
}

export const outOn = (day: string, team: Out[]) => team.flatMap((out, lane) => (out.from <= day && day <= out.to ? [lane] : []));

export function timeOffQuery(fields: JsonObject): JsonValue {
  return { year: isDate(fields.from) ? Number(fields.from.slice(0, 4)) : null };
}

const isHoliday = (value: JsonValue): boolean => isJsonObject(value) && isDate(value.date) && typeof value.name === "string";
const isOut = (value: JsonValue): boolean => isJsonObject(value) && typeof value.label === "string" && isDate(value.from) && isDate(value.to);

function isTimeOffContext(value: JsonValue | undefined): value is TimeOffContext {
  if (!isJsonObject(value) || !isDate(value.today) || typeof value.daysLeft !== "number") return false;
  const { holidays, teamOut } = value;
  return Array.isArray(holidays) && holidays.every(isHoliday) && Array.isArray(teamOut) && teamOut.every(isOut);
}

export const contextFor = (value: JsonValue | undefined): TimeOffContext | null => (isTimeOffContext(value) ? value : null);

export const longText = (day: string) => LONG.format(at(day));
export const fullText = (day: string) => FULL.format(at(day));
export const weekdayText = (day: string) => WEEKDAY.format(at(day));
export const monthDayText = (day: string) => MONTH_DAY.format(at(day));
export const monthText = (month: string) => MONTH_YEAR.format(at(`${month}-01`));
export const dateNumber = (day: string) => String(at(day).getUTCDate());

export function spanText({ from, to }: Range): string {
  if (from === to) return MONTH_DAY.format(at(from));
  return monthOf(from) === monthOf(to) ? `${MONTH_DAY.format(at(from))} – ${String(at(to).getUTCDate())}` : `${MONTH_DAY.format(at(from))} – ${MONTH_DAY.format(at(to))}`;
}

export const whenText = ({ from, to }: Range) => (from === to ? longText(from) : `${longText(from)} to ${longText(to)}`);

export function describe(patch: JsonObject, fields: JsonObject, context?: JsonValue): string {
  if (!("from" in patch) && !("to" in patch)) return "";
  const range = rangeOf({ ...fields, ...patch });
  if (!range) return "";
  const around = contextFor(context);
  if (!around) return `${whenText(range)}.`;
  return `${whenText(range)}. ${usesText(workDays(range.from, range.to, around.holidays).days, around.daysLeft)}.`;
}
