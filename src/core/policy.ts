import { validField } from "./fields";
import type { JsonObject } from "./json";
import type { ActionSpec, GenuiConfig } from "./types";

export type Party = { id: string; label: string };
export type Money = { amount: number; currency: string };
export type Effects = { money?: Money; reaches?: Party[]; item?: Party };
export type AllowanceDraft = {
  action: string;
  to: Party[];
  item: Party | null;
  money: { currency: string; each: number; total: number } | null;
  times: number;
  days: number;
};
export type Allowance = AllowanceDraft & { id: string; grantedAt: string };
export type Used = { times: number; amount: number };
export type AllowanceStatus = { allowance: Allowance; used: Used };
export type Use = { allowance: Allowance; key: string; amount: number; at: string };
export type Reason =
  | { kind: "undescribed" }
  | { kind: "incomplete"; fields: string[] }
  | { kind: "always_asks" }
  | { kind: "money"; money: Money }
  | { kind: "social"; reaches: Party[] }
  | { kind: "irreversible" }
  | { kind: "over_limit"; by: "each" | "total" | "times"; allowance: Allowance };
export type Verdict = { act: "run"; under: Allowance | null } | { act: "ask"; reasons: Reason[] };

const DAY_MS = 86_400_000;
const CURRENCY = /^[A-Z]{3}$/u;
const MAX = { parties: 50, text: 200, times: 1000, days: 366 };
const STEP = 5;
const DRAFT = { times: 10, days: 30, totalOf: 3 };

const cents = (amount: number) => Math.round(amount * 10_000) / 10_000;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.length <= MAX.text;
const isAmount = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const isCurrency = (value: unknown): value is string => typeof value === "string" && CURRENCY.test(value);
const isCount = (value: number, max: number) => Number.isInteger(value) && value >= 1 && value <= max;
const isParty = (value: unknown): value is Party => isObject(value) && isText(value["id"]) && isText(value["label"]);
const isParties = (value: unknown): value is Party[] => Array.isArray(value) && Array.from<unknown>(value).every(isParty);
const isMoney = (value: unknown): value is Money => isObject(value) && isAmount(value["amount"]) && isCurrency(value["currency"]);
const isCap = (value: unknown) =>
  isObject(value) && isCurrency(value["currency"]) && isAmount(value["each"]) && isAmount(value["total"]) && value["each"] > 0 && value["total"] >= value["each"];
const partyOf = ({ id, label }: Party): Party => ({ id, label });
const EFFECTS = new Map<string, (value: unknown) => boolean>([["money", isMoney], ["reaches", isParties], ["item", isParty]]);

function isEffects(value: unknown): value is Effects {
  if (!isObject(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  const plain = prototype === null || Object.getPrototypeOf(prototype) === null;
  return plain && Object.entries(value).every(([name, effect]) => EFFECTS.get(name)?.(effect) === true);
}

export function checkEffects(effects: Effects | null | undefined): Effects | null {
  try {
    if (!isEffects(effects)) return null;
    const { money, reaches, item } = effects;
    return {
      ...(money && { money: { amount: money.amount, currency: money.currency } }),
      ...(reaches && { reaches: reaches.map(partyOf) }),
      ...(item && { item: partyOf(item) }),
    };
  } catch {
    return null;
  }
}

export function effectsOf(spec: ActionSpec | undefined, fields: JsonObject): Effects | null {
  try {
    return checkEffects(spec?.effects?.(fields));
  } catch {
    return null;
  }
}

export function invalidFields(spec: ActionSpec, fields: JsonObject): string[] {
  const unknown = Object.keys(fields).filter((name) => !Object.hasOwn(spec.fields, name));
  const invalid = Object.entries(spec.fields).filter(([name, field]) => !validField(field, Object.hasOwn(fields, name) ? fields[name] : undefined, fields));
  return [...invalid.map(([name]) => name), ...unknown];
}

function inScope(allowance: Allowance, action: string, effects: Effects): boolean {
  if (allowance.action !== action) return false;
  if (allowance.item?.id !== effects.item?.id) return false;
  if (allowance.money?.currency !== effects.money?.currency) return false;
  return (effects.reaches ?? []).every(({ id }) => allowance.to.some((party) => party.id === id));
}

const withinEach = (allowance: Allowance, effects: Effects) => effects.money === undefined || cents(effects.money.amount) <= (allowance.money?.each ?? 0);

export function covers(allowance: Allowance, action: string, effects: Effects): boolean {
  const checked = checkEffects(effects);
  return checked !== null && inScope(allowance, action, checked) && withinEach(allowance, checked);
}

function reasonsFor(spec: ActionSpec, effects: Effects): Reason[] {
  const { money, reaches = [] } = effects;
  return [
    ...(spec.alwaysAsk ? [{ kind: "always_asks" } as const] : []),
    ...(money ? [{ kind: "money", money } as const] : []),
    ...(reaches.length > 0 ? [{ kind: "social", reaches } as const] : []),
    ...(spec.undo === "binding" || spec.undo === "not_needed" ? [] : [{ kind: "irreversible" } as const]),
  ];
}

export type Question = { spec: ActionSpec | undefined; action: string; fields: JsonObject; effects: Effects | null; allowances: Allowance[] };

export function judge({ spec, action, fields, effects: claimed, allowances }: Question): Verdict {
  if (!spec?.fields) return { act: "ask", reasons: [{ kind: "undescribed" }] };
  const invalid = invalidFields(spec, fields);
  if (invalid.length > 0) return { act: "ask", reasons: [{ kind: "incomplete", fields: invalid }] };
  const effects = checkEffects(claimed);
  if (effects === null) return { act: "ask", reasons: [{ kind: "undescribed" }] };
  const reasons = reasonsFor(spec, effects);
  if (reasons.length === 0) return { act: "run", under: null };
  if (spec.alwaysAsk) return { act: "ask", reasons };
  const near = allowances.filter((allowance) => inScope(allowance, action, effects));
  const under = near.find((allowance) => withinEach(allowance, effects));
  if (under) return { act: "run", under };
  const over = near.map((allowance): Reason => ({ kind: "over_limit", by: "each", allowance }));
  return { act: "ask", reasons: [...over.slice(0, 1), ...reasons] };
}

export function usedOf(allowance: Allowance, uses: Use[], now: Date): Used {
  const since = now.getTime() - allowance.days * DAY_MS;
  const counted = uses.filter((use) => use.allowance.id === allowance.id && !(Date.parse(use.at) <= since));
  return { times: counted.length, amount: cents(counted.reduce((sum, { amount }) => sum + (isAmount(amount) ? amount : Infinity), 0)) };
}

export function fits(allowance: Allowance, used: Used, amount: number): "held" | "total" | "times" {
  if (!(used.times + 1 <= allowance.times)) return "times";
  if (amount === 0) return "held";
  return amount > 0 && cents(used.amount + amount) <= (allowance.money?.total ?? 0) ? "held" : "total";
}

function soundDraft({ action, to, item, money, times, days }: AllowanceDraft): AllowanceDraft | null {
  if (!isParties(to) || to.length > MAX.parties || (item !== null && !isParty(item)) || (money !== null && !isCap(money))) return null;
  if (!isCount(times, MAX.times) || !isCount(days, MAX.days)) return null;
  return {
    action,
    to: to.map(partyOf),
    item: item && partyOf(item),
    money: money && { currency: money.currency, each: money.each, total: money.total },
    times,
    days,
  };
}

export function draftAllowance(spec: ActionSpec | undefined, action: string, effects: Effects | null): AllowanceDraft | null {
  const checked = checkEffects(effects);
  if (!spec || spec.alwaysAsk || checked === null || reasonsFor(spec, checked).length === 0) return null;
  const { money, reaches = [], item = null } = checked;
  const each = money ? Math.max(STEP, Math.ceil(cents(money.amount) / STEP) * STEP) : 0;
  return soundDraft({
    action,
    to: reaches,
    item,
    money: money ? { currency: money.currency, each, total: each * DRAFT.totalOf } : null,
    times: DRAFT.times,
    days: DRAFT.days,
  });
}

export function checkAllowance(config: GenuiConfig, draft: AllowanceDraft): AllowanceDraft | null {
  if (!isObject(draft)) return null;
  const spec = Object.hasOwn(config.actions, draft.action) ? config.actions[draft.action] : undefined;
  return spec?.effects && !spec.alwaysAsk ? soundDraft(draft) : null;
}
