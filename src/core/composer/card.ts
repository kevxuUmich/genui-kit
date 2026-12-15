import { isJsonObject, type JsonObject, type JsonValue } from "../json";
import type { FillLine } from "../protocol";
import type { ActionSpec, Candidate, GenuiConfig } from "../types";
import type { Card, Fill } from "./state";

export function newCard(action: string, chosenBy: Card["chosenBy"]): Card {
  return {
    action,
    key: null,
    fields: {},
    mine: [],
    picks: {},
    fill: null,
    asked: null,
    context: undefined,
    account: null,
    stage: "shown",
    result: null,
    error: null,
    chosenBy,
    offer: null,
  };
}

export const shelved = (card: Card): Card => ({ ...card, stage: "shown", key: null, fill: null, offer: null, result: null, error: null });

export function hasValue(value: JsonValue | undefined): boolean {
  if (typeof value === "string") return value.trim() !== "";
  return value !== undefined && value !== null && !(Array.isArray(value) && value.length === 0);
}

export function missingFields(card: Card, config: GenuiConfig): string[] {
  const spec = config.actions[card.action];
  if (!spec) return [];
  return Object.entries(spec.fields)
    .filter(([name, field]) => field.required === true && !hasValue(card.fields[name]))
    .map(([name]) => name);
}

function appendOnce(list: JsonValue | undefined, candidate: Candidate): JsonValue[] {
  const items = Array.isArray(list) ? list : [];
  return items.some((item) => isJsonObject(item) && item["id"] === candidate.id) ? items : [...items, candidate];
}

const without = <V>(record: Record<string, V>, names: string[]) =>
  Object.fromEntries(Object.entries(record).filter(([name]) => !names.includes(name)));

function write(card: Card, fill: Fill, name: string, value: JsonValue): Card {
  if (card.mine.includes(name)) return card;
  const set = fill.set.includes(name) ? fill.set : [...fill.set, name];
  return { ...card, fields: { ...card.fields, [name]: value }, fill: { ...fill, set } };
}

function writeAll(card: Card, fill: Fill, fields: JsonObject, spec: ActionSpec): Card {
  return Object.entries(fields).reduce((next, [name, value]) => {
    const current = next.fill ?? fill;
    return Object.hasOwn(spec.fields, name) ? write(next, current, name, value) : next;
  }, card);
}

function lookup(card: Card, fill: Fill, line: Extract<FillLine, { step: "lookup" }>, spec: ActionSpec): Card {
  const field = Object.hasOwn(spec.fields, line.field) ? spec.fields[line.field] : undefined;
  if (!field || card.mine.includes(line.field)) return card;
  if (line.candidates && line.candidates.length > 0) return { ...card, picks: { ...card.picks, [line.field]: line.candidates } };
  if (!line.value) return card;
  const fresh = !fill.set.includes(line.field);
  const value = field.many === true ? appendOnce(fresh ? [] : card.fields[line.field], line.value) : line.value;
  return write(card, fill, line.field, value);
}

function finish(card: Card, fill: Fill, picks: string[]): Card {
  const keep = new Set([...card.mine, ...fill.set]);
  return {
    ...card,
    fields: Object.fromEntries(Object.entries(card.fields).filter(([name]) => keep.has(name))),
    picks: Object.fromEntries(Object.entries(card.picks).filter(([name]) => picks.includes(name) && !card.mine.includes(name))),
    fill: { ...fill, status: "done" },
  };
}

export function applyLine(card: Card, fill: Fill, line: FillLine, spec: ActionSpec): Card {
  if (line.step === "end") return finish(card, fill, line.picks);
  const stepped: Fill = { ...fill, steps: [...fill.steps, { step: line.step, ms: line.ms }] };
  const next = { ...card, fill: stepped };
  if (line.step === "entities") return next;
  if (line.step === "lookup") return lookup(next, stepped, line, spec);
  return writeAll(next, stepped, line.fields, spec);
}

export function setFields(card: Card, patch: JsonObject, spec: ActionSpec): Card {
  const names = Object.keys(patch).filter((name) => Object.hasOwn(spec.fields, name));
  if (names.length === 0) return card;
  const fields = { ...card.fields, ...Object.fromEntries(names.map((name) => [name, patch[name] ?? null])) };
  return { ...card, fields, mine: [...new Set([...card.mine, ...names])], picks: without(card.picks, names) };
}

export function pick(card: Card, name: string, candidate: Candidate, spec: ActionSpec): Card {
  const field = Object.hasOwn(spec.fields, name) ? spec.fields[name] : undefined;
  if (field?.kind !== "entity") return card;
  const value = field.many === true ? appendOnce(card.fields[name], candidate) : candidate;
  const mine = card.mine.includes(name) ? card.mine : [...card.mine, name];
  return { ...card, fields: { ...card.fields, [name]: value }, mine, picks: without(card.picks, [name]) };
}
