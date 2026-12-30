import { isJsonObject, judge, type Change, type JsonObject, type Reason } from "@kevinxu-cmd/genui-kit";
import { inviteLimit } from "../../cards/pull-request/fixture";
import { pullCandidate } from "../../cards/pull-request/logic";
import { people } from "../data/people";
import { storeEffects, usualProduct } from "../data/products";
import { ACTIONS } from "./fields";
import { listText } from "./limits";

export type Approval = { id: string; heading: string; tool: string; action: string; args: JsonObject; was: string | null; reasons?: Reason[] };

const NOUNS: Record<string, string> = {
  to: "the recipients",
  attachment: "the attachment",
  subject: "the subject",
  body: "the message",
  title: "the title",
  start: "the time",
  end: "the time",
  guests: "the guests",
  item: "the item",
  product: "the product",
  quantity: "the quantity",
  pull: "the pull request",
  verdict: "the review",
  comment: "the comment",
};

const pad = (value: number) => String(value).padStart(2, "0");

export function workday(now: Date): string {
  const ahead = now.getDay() === 6 ? 2 : now.getDay() === 0 ? 1 : 0;
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead);
  return `${String(day.getFullYear())}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

const priya = people.filter(({ id }) => id === "priya-shah");
const standup = people.filter(({ id }) => id === "maya-chen" || id === "priya-shah");

export function reorderOf(now: Date, timeZone: string): Approval & { reasons: Reason[] } {
  const action = "buy_product";
  const args = { item: "socks", product: usualProduct("socks", now, timeZone), quantity: "1" };
  const verdict = judge({ spec: ACTIONS[action], action, fields: args, effects: storeEffects(args, now, timeZone), allowances: [] });
  return { id: "reorder", heading: "Reorder Crew socks, 6 pairs", tool: "amazon_order", action, args, was: null, reasons: verdict.act === "ask" ? verdict.reasons : [] };
}

export function approvals(now: Date, timeZone: string): Approval[] {
  const day = workday(now);
  return [
    {
      id: "review",
      heading: "Review Sam Rivera's pull request",
      tool: "github_review_pull_request",
      action: "review_pull_request",
      args: { pull: pullCandidate(inviteLimit), verdict: "Approve", comment: "Looks good. The limit holds in the test, and nothing is sent once someone is over it." },
      was: null,
    },
    {
      id: "move",
      heading: "Move Standup to 10:30",
      tool: "calendar_update_event",
      action: "create_event",
      args: { title: "Standup", start: { dateTime: `${day}T10:30`, timeZone }, end: { dateTime: `${day}T10:45`, timeZone }, guests: standup },
      was: "10:00 – 10:15",
    },
    reorderOf(now, timeZone),
    {
      id: "reply",
      heading: "Reply to Priya Shah",
      tool: "mail_send",
      action: "send_email",
      args: { to: priya, subject: "Re: Launch checklist", body: "Thanks, Priya. I'll send the checklist by Thursday, with the open items marked." },
      was: null,
    },
  ];
}

const PAST = new Map([["Move", "Moved"], ["Reorder", "Reordered"], ["Reply", "Replied"], ["Review", "Reviewed"]]);
export const doneTitle = (title: string): string => title.replace(/^\w+/u, (verb) => PAST.get(verb) ?? verb);

export function changedText(changes: Change[], then = ""): string | null {
  const nouns = [...new Set(changes.map((change) => NOUNS[change.field] ?? change.field))];
  return nouns.length === 0 ? null : `You changed ${listText(nouns)}${then}.`;
}

export function titleOf(approval: Approval, fields: JsonObject): string {
  const { start, title, product } = fields;
  if (approval.action === "buy_product") return isJsonObject(product) && typeof product.label === "string" ? `Reorder ${product.label}` : approval.heading;
  if (approval.id !== "move" || !isJsonObject(start) || typeof start.dateTime !== "string") return approval.heading;
  return `Move ${typeof title === "string" && title.trim() ? title.trim() : "the event"} to ${start.dateTime.slice(11, 16)}`;
}
