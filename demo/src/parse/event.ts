import { normalise, type Draft, type ParseContext } from "@kevinxu-cmd/genui-kit";
import { addDays, atMinutes, clashes, dayOf, firstName, rangeText, weekdayText, weekOf, type Span } from "../../cards/event/logic";
import { calendarContext } from "../data/calendars";
import { people } from "../data/people";
import { readTiming, type Timing } from "./times";

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function namedGuests(text: string): string[] {
  const list = text.match(/\bwith\s+(.+?)(?=\s+(?:about|on|at|for|to|this|next|today|tomorrow|monday|tuesday|wednesday|thursday|friday)\b|$)/iu)?.[1];
  if (!list) return [];
  return list.split(/\s*(?:,|&|\band\b)\s*/iu).map(normalise)
    .filter((name) => people.some(({ label }) => normalise(label) === name || normalise(firstName(label)) === name));
}

function titleOf(subject: string): string {
  const cleaned = subject.replace(/\s+/gu, " ")
    .replace(/^(?:please )?(?:schedule|book|arrange|set up|create|add|plan)\b\s*/iu, "")
    .replace(/^(?:a |an |the )/iu, "").replace(/\b(?:on|for|at|with|about|to my calendar|please)\s*$/iu, "").trim();
  const title = cleaned.replace(/^(?:meeting|call) (?:about|to discuss) /iu, "")
    .replace(/\bwith (\p{L}+)/giu, (_, name: string) => "with " + capitalize(name));
  return capitalize(/^(?:with|about)\b/iu.test(title) ? "Meeting " + title : title || "Meeting");
}

function daysFor(text: string, timing: Timing): string[] {
  const today = timing.now.slice(0, 10);
  const nextWeek = /\bnext week\b/iu.test(text);
  if (timing.times && !nextWeek) return [dayOf(timing.times.start)];
  const first = nextWeek ? addDays(weekOf(today), 7) : today;
  return Array.from({ length: nextWeek ? 5 : 14 }, (_, i) => addDays(first, i))
    .filter((day) => day < addDays(weekOf(day), 5));
}

function hoursFor(text: string): number[] {
  if (/\blunch\b/iu.test(text)) return [12, 12.5, 11.5, 13];
  if (/\bevening\b/iu.test(text)) return [18, 19, 20];
  const hours = Array.from({ length: 16 }, (_, i) => 9 + i / 2);
  if (/\bafternoon\b/iu.test(text)) return hours.filter((hour) => hour >= 13);
  if (/\bmorning\b/iu.test(text)) return hours.filter((hour) => hour < 12);
  return hours;
}

function openings(text: string, timing: Timing, timeZone: string): Span[] {
  const names = namedGuests(text);
  const guests = people.filter(({ label }) => names.includes(normalise(firstName(label))) || names.includes(normalise(label))).map(({ id }) => id);
  const hours = hoursFor(text);
  const slots: Span[] = [];
  for (const day of daysFor(text, timing)) {
    const context = calendarContext({ week: weekOf(day), timeZone, guests });
    let last = -Infinity;
    for (const hour of hours) {
      const minute = hour * 60;
      if (minute < last + 120 || minute + timing.minutes > (hour < 17 ? 17 : 22) * 60) continue;
      const start = atMinutes({ dateTime: day + "T00:00", timeZone }, minute);
      if (start.dateTime <= timing.now) continue;
      const span: Span = { start: { ...start, suggested: true }, end: atMinutes(start, minute + timing.minutes) };
      if (context && clashes(span, context).length) continue;
      slots.push(span);
      last = minute;
    }
  }
  return slots;
}

export function draftEvent(text: string, ctx: ParseContext): Draft {
  const timing = readTiming(text, ctx);
  const title = titleOf(timing.subject);
  if (timing.timed && timing.times) {
    return { fields: timing.times.start.dateTime > timing.now ? { title, ...timing.times } : { title } };
  }
  const slots = openings(text, timing, ctx.timeZone);
  const [first] = slots;
  if (!first) return { fields: { title } };
  const options = Object.fromEntries(slots.map((span) => {
    const day = dayOf(span.start);
    return [[weekdayText(day), day, rangeText(span)].join(" "), span];
  }));
  return { fields: { title, ...first }, choice: { field: "start", options } };
}
