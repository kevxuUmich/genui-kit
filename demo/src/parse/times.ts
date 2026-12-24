import * as chrono from "chrono-node";
import type { ParseContext } from "@kevinxu-cmd/genui-kit";
import type { Span } from "../../cards/event/logic";

export type Timing = { times: Span | null; subject: string; now: string; minutes: number; timed: boolean };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const DEFAULT_MINUTES = 60;
const COUNTS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };
const LENGTH = /(?<!\b(?:in|within)\s+)\b(?:(half an hour)|(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)|(an?|one|two|three|four)\s+(hours?|hrs?|minutes?|mins?))\b/giu;
const RELATIVE = /\b(?:next|last|this|coming)\b/iu;

export function floatingNow(ctx: ParseContext): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ctx.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(ctx.now);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((each) => each.type === type)?.value);
  return new Date(Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute")));
}

function lengthOf(text: string): { rest: string; minutes: number | null } {
  const found = [...text.matchAll(LENGTH)];
  if (found.length === 0) return { rest: text, minutes: null };
  const minutes = found.reduce((sum, [, half, digits, digitUnit, word, wordUnit]) => {
    if (half !== undefined) return sum + 30;
    const count = digits === undefined ? (COUNTS[word?.toLowerCase() ?? ""] ?? 0) : Number(digits);
    return sum + count * ((digitUnit ?? wordUnit ?? "").toLowerCase().startsWith("h") ? 60 : 1);
  }, 0);
  return { rest: text.replace(LENGTH, " "), minutes: minutes > 0 ? minutes : null };
}

const at = (date: Date, hour: number, minute: number) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute));

function hourOf(component: chrono.ParsedComponents): number {
  const hour = component.get("hour") ?? 0;
  return !component.isCertain("meridiem") && hour >= 1 && hour <= 7 ? hour + 12 : hour;
}

function startOf(found: chrono.ParsedResult, text: string, now: Date): Date {
  const timed = found.start.isCertain("hour");
  const hour = timed ? hourOf(found.start) : /\blunch\b/iu.test(text) ? 12 : 9;
  const minute = timed ? (found.start.get("minute") ?? 0) : 0;
  if (found.start.isCertain("day") || RELATIVE.test(found.text)) return at(found.start.date(), hour, minute);
  const weekday = found.start.isCertain("weekday") ? found.start.get("weekday") : null;
  for (let ahead = 0; ahead <= 7; ahead += 1) {
    const day = at(new Date(now.getTime() + ahead * DAY), hour, minute);
    if (day > now && (weekday === null || day.getUTCDay() === weekday)) return day;
  }
  return at(found.start.date(), hour, minute);
}

function endOf(found: chrono.ParsedResult, start: Date, minutes: number | null): Date {
  const end = found.end;
  if (!end?.isCertain("hour")) return new Date(start.getTime() + (minutes ?? DEFAULT_MINUTES) * MINUTE);
  const close = at(start, hourOf(end), end.get("minute") ?? 0);
  return close > start ? close : new Date(close.getTime() + DAY);
}

const stamp = (date: Date) => date.toISOString().slice(0, 16);

export function readTiming(text: string, ctx: ParseContext): Timing {
  const now = floatingNow(ctx);
  const { rest, minutes } = lengthOf(text);
  const [found] = chrono.parse(rest, { instant: now, timezone: 0 }, { forwardDate: true });
  const base = { now: stamp(now), minutes: minutes ?? DEFAULT_MINUTES, subject: rest.trim() };
  if (!found) return { ...base, times: null, timed: false };
  const start = startOf(found, text, now);
  const end = endOf(found, start, minutes);
  const times = { start: { dateTime: stamp(start), timeZone: ctx.timeZone }, end: { dateTime: stamp(end), timeZone: ctx.timeZone } };
  return { ...base, times, timed: found.start.isCertain("hour"), subject: rest.replace(found.text, " ").trim() };
}
