import type { JsonObject } from "@kevinxu-cmd/genui-kit";
import type { ReactElement } from "react";
import { dateNumber, dayOf, minutesOf, minutesRange, spanOf } from "../../cards/event/logic";
import { calendarContext } from "../data/calendars";
import { workday } from "./feed-items";

export const today = new Date();
export const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const day = workday(today);
const calendar = calendarContext({ week: day, timeZone: zone, guests: [] });
const events = calendar?.people[0]?.busy.filter((item) => item.day === day) ?? [];

const HOLD = { day, start: 960, end: 1020, title: "Focus time" };

export function Agenda({ moved, held }: { moved: JsonObject | null; held: boolean }): ReactElement {
  const span = moved && spanOf(moved);
  const meetings = [...events, ...(held ? [HOLD] : [])].flatMap((item) => {
    if (!span || item.title !== "Standup") return [item];
    if (dayOf(span.start) !== day) return [];
    return [{ ...item, start: minutesOf(span.start), end: minutesOf(span.end), title: typeof moved.title === "string" ? moved.title : item.title }];
  });
  return (
    <div className="agenda">
      <h3 className="feed-h">{[0, 6].includes(today.getDay()) ? "Monday" : "Today"} <span>{dateNumber(day)}</span></h3>
      {meetings.sort((a, b) => a.start - b.start).map((item) => (
        <div key={`${String(item.start)}-${item.title ?? ""}`}>
          {item.title}
          <small>{minutesRange(item.start, item.end)}</small>
        </div>
      ))}
    </div>
  );
}
