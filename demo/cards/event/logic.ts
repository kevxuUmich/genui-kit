import { isJsonObject, type Candidate, type Effects, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";

export type EventTime = { dateTime: string; timeZone: string; suggested?: true };
export type Span = { start: EventTime; end: EventTime };
export type Busy = { day: string; start: number; end: number; title: string | null };
export type Person = { id: string; label: string; busy: Busy[] };
export type EventContext = { week: string; timeZone: string; people: Person[] };
export type EventFields = { title?: string; start?: JsonValue; end?: JsonValue; guests?: Candidate[] };
export type Hours = { from: number; to: number };
export type Clash = { person: string; title: string | null };
export type Pull = { mode: "move" | "resize"; minutes: number; days: number };

export const T0 = 540;
export const T1 = 1020;
export const STEP = 15;
export const DAY = 1440;
export const YOU = "you";

const MINUTE = 60_000;
const WALL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u;
const DATE = /^\d{4}-\d{2}-\d{2}$/u;
const LONG = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const SHORT = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const MONTH_DAY = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
const midnight = (day: string) => Date.parse(`${day}T00:00Z`) / MINUTE;
const instant = (time: EventTime) => Date.parse(`${time.dateTime}Z`) / MINUTE;

export const dayOf = (time: EventTime) => time.dateTime.slice(0, 10);
export const addDays = (day: string, days: number) => new Date((midnight(day) + days * DAY) * MINUTE).toISOString().slice(0, 10);
export const weekDays = (week: string) => Array.from({ length: 7 }, (_, index) => addDays(week, index));
export const snap = (minutes: number) => Math.round(minutes / STEP) * STEP;

export function isCandidate(value: JsonValue | undefined): value is Candidate {
  return isJsonObject(value) && typeof value.id === "string" && typeof value.label === "string" && typeof value.detail === "string";
}

export function isEventTime(value: JsonValue | undefined): value is EventTime {
  return isJsonObject(value) && typeof value.dateTime === "string" && WALL.test(value.dateTime) && typeof value.timeZone === "string";
}

export function minutesOf(time: EventTime): number {
  return Number(time.dateTime.slice(11, 13)) * 60 + Number(time.dateTime.slice(14, 16));
}

export function atMinutes(time: EventTime, minutes: number): EventTime {
  return { dateTime: new Date((midnight(dayOf(time)) + minutes) * MINUTE).toISOString().slice(0, 16), timeZone: time.timeZone };
}

export function onDay(time: EventTime, day: string): EventTime {
  return { dateTime: `${day}${time.dateTime.slice(10)}`, timeZone: time.timeZone };
}

export const lengthOf = (span: Span) => instant(span.end) - instant(span.start);

export function spanOf(fields: JsonObject): Span | null {
  const { start, end } = fields;
  return isEventTime(start) && isEventTime(end) && instant(end) > instant(start) ? { start, end } : null;
}

export function guestsOf(fields: JsonObject): Candidate[] {
  return Array.isArray(fields.guests) ? fields.guests.filter(isCandidate) : [];
}

export function windowOf(span: Span): Hours {
  const start = minutesOf(span.start);
  return { from: Math.min(T0, Math.floor(start / 60) * 60), to: Math.max(T1, Math.min(DAY, Math.ceil((start + lengthOf(span)) / 60) * 60)) };
}

export function moveBy(span: Span, minutes: number, window: Hours = { from: T0, to: T1 }): Span {
  const length = lengthOf(span);
  const start = clamp(snap(minutesOf(span.start) + minutes), window.from, Math.max(window.from, window.to - length));
  return { start: atMinutes(span.start, start), end: atMinutes(span.start, start + length) };
}

export function resizeBy(span: Span, minutes: number, window: Hours = { from: T0, to: T1 }): Span {
  const start = minutesOf(span.start);
  const end = clamp(snap(start + lengthOf(span) + minutes), start + STEP, Math.max(start + STEP, window.to));
  return { start: span.start, end: atMinutes(span.start, end) };
}

export function toDay(span: Span, day: string): Span {
  const start = onDay(span.start, day);
  return { start, end: atMinutes(start, minutesOf(start) + lengthOf(span)) };
}

export function keyMove(key: string, shift: boolean, span: Span, hours: Hours): Span | null {
  const step = key === "ArrowUp" ? -STEP : key === "ArrowDown" ? STEP : 0;
  if (step !== 0) return shift ? resizeBy(span, step, hours) : moveBy(span, step, hours);
  const days = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0;
  return days === 0 ? null : toDay(span, addDays(dayOf(span.start), days));
}

const indexInWeek = (day: string) => weekDays(weekOf(day)).indexOf(day);

export function reach(span: Span, { mode, minutes, days }: Pull, hours: Hours): Pull {
  const start = minutesOf(span.start);
  const end = start + lengthOf(span);
  if (mode === "resize") return { mode, minutes: clamp(minutes, start + STEP - end, hours.to - end), days: 0 };
  const index = indexInWeek(dayOf(span.start));
  return { mode, minutes: clamp(minutes, hours.from - start, hours.to - end), days: clamp(days, -index, 6 - index) };
}

export function pulled(span: Span, pull: Pull, hours: Hours): Span {
  const { mode, minutes, days } = reach(span, pull, hours);
  const timed = Math.round(minutes / STEP) === 0 ? span : mode === "resize" ? resizeBy(span, minutes, hours) : moveBy(span, minutes, hours);
  return Math.round(days) === 0 ? timed : toDay(timed, addDays(dayOf(span.start), Math.round(days)));
}

export function placed(span: Span, minute: number, day: string, hours: Hours): Span {
  const moved = moveBy(span, Math.floor(minute / STEP) * STEP - minutesOf(span.start), hours);
  return day === dayOf(moved.start) ? moved : toDay(moved, day);
}

export const sameSpan = (a: Span, b: Span) => a.start.dateTime === b.start.dateTime && a.end.dateTime === b.end.dateTime;

export function weekOf(day: string): string {
  return addDays(day, -((new Date(midnight(day) * MINUTE).getUTCDay() + 6) % 7));
}

export function eventQuery(fields: JsonObject): JsonValue | null {
  const { start } = fields;
  if (!isEventTime(start)) return null;
  return { week: weekOf(dayOf(start)), timeZone: start.timeZone, guests: guestsOf(fields).map((guest) => guest.id) };
}

export const eventEffects = (fields: JsonObject): Effects => ({ reaches: guestsOf(fields).map(({ id, label }) => ({ id, label })) });

function isBusy(value: JsonValue): boolean {
  return isJsonObject(value) && typeof value.day === "string" && typeof value.start === "number" && typeof value.end === "number" && (value.title === null || typeof value.title === "string");
}

function isPerson(value: JsonValue): boolean {
  return isJsonObject(value) && typeof value.id === "string" && typeof value.label === "string" && Array.isArray(value.busy) && value.busy.every(isBusy);
}

function isEventContext(value: JsonValue | undefined): value is EventContext {
  return isJsonObject(value) && typeof value.week === "string" && DATE.test(value.week) && typeof value.timeZone === "string" && Array.isArray(value.people) && value.people.every(isPerson);
}

export function contextFor(fields: JsonObject, context: JsonValue | undefined): EventContext | null {
  const query = eventQuery(fields);
  if (!isJsonObject(query) || !isEventContext(context) || context.week !== query.week || context.timeZone !== query.timeZone) return null;
  return { ...context, people: peopleOf(fields, context) };
}

export function overlaps(span: Span, busy: Busy): boolean {
  return midnight(busy.day) + busy.start < instant(span.end) && midnight(busy.day) + busy.end > instant(span.start);
}

export function clashes(span: Span, context: EventContext): Clash[] {
  return context.people.flatMap((person) => person.busy.filter((busy) => overlaps(span, busy)).map((busy) => ({ person: person.id, title: busy.title })));
}

export function peopleOf(fields: JsonObject, context: EventContext | null): Person[] {
  const busy = new Map(context?.people.map((person) => [person.id, person.busy]));
  return [{ id: YOU, label: "You" }, ...guestsOf(fields)].map(({ id, label }) => ({ id, label, busy: busy.get(id) ?? [] }));
}

export const firstName = (label: string) => label.split(" ")[0] ?? label;

export function initials(label: string): string {
  const words = label.trim().split(/\s+/u).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

export function toneOf(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 997;
  return hash % 6;
}

function listed(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1) ?? ""}`;
}

export function clashText(span: Span, context: EventContext): string {
  const found = clashes(span, context);
  if (found.length === 0) return context.people.length === 1 ? "Free" : context.people.length === 2 ? "Both free" : "Everyone is free";
  const names = new Map(context.people.map((person) => [person.id, person.id === YOU ? "your" : `${firstName(person.label)}'s`]));
  return `Overlaps ${listed([...new Set(found.map((clash) => clash.title ?? `${names.get(clash.person) ?? "their"} busy time`))])}`;
}

function clock(minutes: number, meridiem: boolean): string {
  const time = ((minutes % DAY) + DAY) % DAY;
  const hour = Math.floor(time / 60);
  const minute = time % 60;
  const text = `${String(((hour + 11) % 12) + 1)}${minute === 0 ? "" : `:${String(minute).padStart(2, "0")}`}`;
  return meridiem ? `${text} ${hour < 12 ? "AM" : "PM"}` : text;
}

export function minutesRange(from: number, to: number, joiner = " – "): string {
  const together = to - from < 720 && (from % DAY < 720) === (to % DAY < 720);
  return `${clock(from, !together)}${joiner}${clock(to, true)}`;
}

export const rangeText = (span: Span, joiner = " – ") => minutesRange(minutesOf(span.start), minutesOf(span.start) + lengthOf(span), joiner);

export const hourText = (minutes: number, window: Hours) => clock(minutes, minutes === window.from || minutes === window.to || minutes === 720);
export const startText = (span: Span) => clock(minutesOf(span.start), true);
export const dayText = (day: string) => LONG.format(new Date(midnight(day) * MINUTE));
export const weekdayText = (day: string) => SHORT.format(new Date(midnight(day) * MINUTE));
export const weekText = (week: string) => `Week of ${MONTH_DAY.format(new Date(midnight(week) * MINUTE))}`;
export const dateNumber = (day: string) => String(Number(day.slice(8, 10)));

export function lengthText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return [hours > 0 ? `${String(hours)} hr` : "", minutes % 60 > 0 ? `${String(minutes % 60)} min` : ""].filter(Boolean).join(" ");
}

export const whenText = (span: Span) => `${dayText(dayOf(span.start))}, ${rangeText(span, " to ")}`;

export function describe(patch: JsonObject, fields: JsonObject, context?: JsonValue): string {
  if (patch.start === undefined && patch.end === undefined) return "";
  const after = { ...fields, ...patch };
  const span = spanOf(after);
  if (span === null) return "";
  const around = contextFor(after, context);
  return around ? `${whenText(span)}. ${clashText(span, around)}.` : whenText(span);
}
