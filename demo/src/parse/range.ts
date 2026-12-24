import * as chrono from "chrono-node";
import type { ParseContext } from "@kevinxu-cmd/genui-kit";
import { floatingNow } from "./times";

export type Range = { from?: string; to?: string };

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

function nextYear(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  return dayOf(date);
}

export function readRange(text: string, ctx: ParseContext): Range {
  const now = floatingNow(ctx);
  const [found] = chrono.parse(text, { instant: now, timezone: 0 }, { forwardDate: true });
  if (!found) return {};
  const today = dayOf(now);
  let from = dayOf(found.start.date());
  while (from < today && !found.start.isCertain("year")) from = nextYear(from);
  const end = found.end;
  let to = end ? dayOf(end.date()) : from;
  while (to < from && !(end?.isCertain("year") ?? false)) to = nextYear(to);
  return { from, to };
}
