import { isJsonObject, type Change, type JsonObject } from "@kevinxu-cmd/genui-kit";
import { people } from "../data/people";

export type Approval = { id: string; heading: string; tool: string; action: string; args: JsonObject; was: string | null; note: string | null };

const NOUNS: Record<string, string> = {
  to: "the recipients",
  attachment: "the attachment",
  subject: "the subject",
  body: "the message",
  title: "the title",
  start: "the time",
  end: "the time",
  guests: "the guests",
};

const pad = (value: number) => String(value).padStart(2, "0");

export function workday(now: Date): string {
  const ahead = now.getDay() === 6 ? 2 : now.getDay() === 0 ? 1 : 0;
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead);
  return `${String(day.getFullYear())}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

const priya = people.find((person) => person.id === "priya-shah");

export function approvals(now: Date, timeZone: string): Approval[] {
  const day = workday(now);
  return [
    {
      id: "move",
      heading: "Move Standup to 10:30",
      tool: "calendar_update_event",
      action: "create_event",
      args: { title: "Standup", start: { dateTime: `${day}T10:30`, timeZone }, end: { dateTime: `${day}T10:45`, timeZone } },
      was: "10:00 – 10:15",
      note: "6 guests will be notified.",
    },
    {
      id: "reply",
      heading: "Reply to Priya Shah",
      tool: "mail_send",
      action: "send_email",
      args: { to: priya ? [priya] : [], subject: "Re: Launch checklist", body: "Thanks, Priya. I'll send the checklist by Thursday, with the open items marked." },
      was: null,
      note: null,
    },
  ];
}

const listText = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1) ?? ""}`);

export function changedText(changes: Change[]): string | null {
  const nouns = [...new Set(changes.map((change) => NOUNS[change.field] ?? change.field))];
  return nouns.length === 0 ? null : `You changed ${listText(nouns)}.`;
}

export function titleOf(approval: Approval, fields: JsonObject): string {
  const { start, title } = fields;
  if (approval.id !== "move" || !isJsonObject(start) || typeof start.dateTime !== "string") return approval.heading;
  return `Move ${typeof title === "string" && title.trim() ? title.trim() : "the event"} to ${start.dateTime.slice(11, 16)}`;
}
