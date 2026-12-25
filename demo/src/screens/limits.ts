import type { Allowance, AllowanceDraft, AllowanceStatus, Money, Party, Reason } from "@kevinxu-cmd/genui-kit";
import { fieldLabel, labelOf } from "./fields";

export type LimitValues = { each: string; total: string; days: string; times: string };
export type LimitProblem = { field: keyof LimitValues; text: string };

const NAMED = 3;
const VERBS = new Map([["buy_product", "Reorder"], ["send_email", "Email"]]);

export const moneyText = ({ amount, currency }: Money): string =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, trailingZeroDisplay: "stripIfInteger" }).format(amount);

export const listText = (items: string[]): string => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1) ?? ""}`);

export function spendText(reasons: Reason[]): string | null {
  const spends = reasons.find((reason) => reason.kind === "money");
  return spends ? moneyText(spends.money) : null;
}

function reachText(action: string, reaches: Party[]): string {
  const [verb, noun] = action === "create_event" ? ["notifies", "guests"] : ["reaches", "people"];
  return `${verb} ${reaches.length > NAMED ? `${String(reaches.length)} ${noun}` : listText(reaches.map(({ label }) => label))}`;
}

function overText({ by, allowance }: Extract<Reason, { kind: "over_limit" }>): string {
  const { money, times } = allowance;
  if (by === "times" || !money) return `you allowed it ${String(times)} times`;
  const { currency, each, total } = money;
  if (by === "total") return `it would pass your ${moneyText({ amount: total, currency })} limit`;
  return `it costs more than the ${moneyText({ amount: each, currency })} you allowed each time`;
}

function causeOf(action: string, reasons: Reason[]): string | null {
  const over = reasons.find((reason) => reason.kind === "over_limit");
  if (over) return overText(over);
  const incomplete = reasons.find((reason) => reason.kind === "incomplete");
  if (incomplete) return `it needs ${listText(incomplete.fields.map((field) => fieldLabel(action, field)))}`;
  const kinds = new Set(reasons.map(({ kind }) => kind));
  if (kinds.has("always_asks")) return "you always decide this";
  const effects = reasons.flatMap((reason) => {
    if (reason.kind === "money") return [`spends ${moneyText(reason.money)}`];
    return reason.kind === "social" ? [reachText(action, reason.reaches)] : [];
  });
  if (effects.length > 0) return `it ${listText(effects)}`;
  if (kinds.has("irreversible")) return "it cannot be undone";
  return kinds.has("undescribed") ? "the app has not said what it does" : null;
}

export function reasonText(action: string, reasons: Reason[]): string | null {
  const cause = causeOf(action, reasons);
  return cause && `Stopped because ${cause}.`;
}

type Scope = Pick<AllowanceDraft, "action" | "item" | "to">;
const lowerFirst = (text: string) => `${text.slice(0, 1).toLowerCase()}${text.slice(1)}`;

export const limitName = ({ action, item, to }: Scope): string => `${VERBS.get(action) ?? labelOf(action)} ${item?.label ?? listText(to.map(({ label }) => label))}`.trim();
export const grantText = (scope: Scope): string => `Let the agent ${lowerFirst(limitName(scope))}`;
export const grantedText = (scope: Scope): string => `The agent can now ${lowerFirst(limitName(scope))} without asking you.`;
export const offerText = (scope: Scope): string => (scope.item ? `Let the agent ${lowerFirst(VERBS.get(scope.action) ?? labelOf(scope.action))} these` : grantText(scope));

export const spentText = ({ allowance: { money, times }, used }: AllowanceStatus): string =>
  money ? `${moneyText({ amount: used.amount, currency: money.currency })} of ${moneyText({ amount: money.total, currency: money.currency })} used` : `${String(used.times)} of ${String(times)} times used`;

export function usedText(status: AllowanceStatus): string {
  const { money, times, days } = status.allowance;
  return [spentText(status), ...(money ? [`${String(status.used.times)} of ${String(times)} times`] : []), days === 1 ? "last day" : `last ${String(days)} days`].join(" · ");
}

export const eachText = ({ money }: Allowance): string | null => money && `Up to ${moneyText({ amount: money.each, currency: money.currency })} each`;

export const valuesOf = ({ money, days, times }: AllowanceDraft): LimitValues => ({ each: String(money?.each ?? ""), total: String(money?.total ?? ""), days: String(days), times: String(times) });

const numberIn = (text: string, pattern: RegExp): number => (pattern.test(text.trim()) ? Number(text) : NaN);
const dollarsIn = (text: string) => numberIn(text, /^(?:\d{1,6}(?:\.\d{0,2})?|\.\d{1,2})$/u);
const countIn = (text: string) => numberIn(text, /^\d{1,4}$/u);

export const limitFrom = (offer: AllowanceDraft, { each, total, days, times }: LimitValues): AllowanceDraft => ({
  ...offer,
  money: offer.money && { currency: offer.money.currency, each: dollarsIn(each), total: dollarsIn(total) },
  days: countIn(days),
  times: countIn(times),
});

export function problemIn({ money, days, times }: AllowanceDraft): LimitProblem | null {
  if (money && !(money.each > 0)) return { field: "each", text: "Enter the most it can spend each time, such as 20." };
  if (money && !(money.total >= money.each)) return { field: "total", text: "The total has to be at least the amount for each time." };
  if (!(days >= 1 && days <= 366)) return { field: "days", text: "Enter a whole number of days from 1 to 366." };
  if (!(times >= 1 && times <= 1000)) return { field: "times", text: "Enter a whole number of times from 1 to 1000." };
  return null;
}
