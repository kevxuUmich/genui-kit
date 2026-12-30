import { hasValue, isRequired } from "../fields";
import { isJsonObject, type JsonObject, type JsonValue } from "../json";
import type { FillLine } from "../protocol";
import type { ActionSpec, Candidate, GenuiConfig } from "../types";
import type { Card, Choice, ComposerEvent, Fill } from "./state";

export function newCard(action: string, chosenBy: Card["chosenBy"]): Card {
  return {
    action,
    key: null,
    text: null,
    fields: {},
    mine: [],
    picks: [],
    fill: null,
    asked: null,
    context: undefined,
    account: null,
    stage: "shown",
    result: null,
    error: null,
    errorCode: null,
    chosenBy,
    offer: null,
    alone: false,
    refused: null,
    undo: "none",
  };
}

const edited = (card: Card): Card => ({ ...card, alone: false, refused: card.refused && [] });

export function invalidateFill(card: Card): Card {
  const fields = Object.fromEntries(Object.entries(card.fields).filter(([name]) => card.mine.includes(name)));
  const picks = card.picks.filter((choice) => choice.chosen !== null);
  const fill = card.fill ? { ...card.fill, status: "stale" as const, set: [] } : null;
  return { ...card, refused: card.refused && [], fields, picks, fill };
}

export const shelved = (card: Card): Card => ({
  ...invalidateFill(card), stage: "shown", key: null, text: null, fill: null, offer: null, alone: false, result: null, error: null, errorCode: null,
});

export function missingFields(card: Card, config: GenuiConfig): string[] {
  const spec = config.actions[card.action];
  if (!spec) return [];
  return Object.entries(spec.fields)
    .filter(([name, field]) => !hasValue(card.fields[name]) && isRequired(field, card.fields))
    .map(([name]) => name);
}

function appendOnce(list: JsonValue | undefined, candidate: Candidate): JsonValue[] {
  const items = Array.isArray(list) ? list : [];
  return items.some((item) => isJsonObject(item) && item["id"] === candidate.id) ? items : [...items, candidate];
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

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

function remembered(card: Card, field: string, query: string, candidates: Candidate[]): Candidate | null {
  const answer = card.picks.find((choice) => choice.field === field && choice.chosen !== null && sameName(choice.query, query))?.chosen;
  return answer ? candidates.find((one) => one.id === answer.id) ?? null : null;
}

function lookup(card: Card, fill: Fill, line: Extract<FillLine, { step: "lookup" }>, spec: ActionSpec): Card {
  const field = Object.hasOwn(spec.fields, line.field) ? spec.fields[line.field] : undefined;
  if (field?.kind !== "entity" || card.mine.includes(line.field)) return card;
  const many = field.many === true;
  const list = fill.set.includes(line.field) ? card.fields[line.field] : [];
  const candidates = line.candidates ?? [];
  const value = candidates.length > 0 ? remembered(card, line.field, line.query, candidates) : (line.value ?? null);
  if (value) return write(card, fill, line.field, many ? appendOnce(list, value) : value);
  if (candidates.length === 0) return card;
  const choice: Choice = { field: line.field, query: line.query, candidates, chosen: null, text: fill.text };
  const picks = [...card.picks.filter((one) => one.field !== line.field || !sameName(one.query, line.query)), choice];
  return write({ ...card, picks }, fill, line.field, many ? (Array.isArray(list) ? list : []) : null);
}

function finish(card: Card, fill: Fill, open: string[]): Card {
  const keep = new Set([...card.mine, ...fill.set]);
  const live = (choice: Choice) => !card.mine.includes(choice.field) && (choice.chosen !== null || (choice.text === fill.text && open.includes(choice.field)));
  return {
    ...card,
    fields: Object.fromEntries(Object.entries(card.fields).filter(([name]) => keep.has(name))),
    picks: card.picks.filter(live),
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
  return { ...edited(card), fields, mine: [...new Set([...card.mine, ...names])], picks: card.picks.filter((choice) => !names.includes(choice.field)) };
}

export function pick(card: Card, event: Extract<ComposerEvent, { type: "picked" }>, spec: ActionSpec): Card {
  const { field: name, candidate, query } = event;
  const field = Object.hasOwn(spec.fields, name) ? spec.fields[name] : undefined;
  if (field?.kind !== "entity") return card;
  const matches = card.picks.flatMap((choice) => {
    if (choice.field !== name || choice.chosen !== null || (query !== undefined && choice.query !== query)) return [];
    const chosen = choice.candidates.find((option) => option.id === candidate.id);
    return chosen ? [{ choice, chosen }] : [];
  });
  const [match] = matches;
  if (!match || matches.length !== 1) return card;
  const { choice, chosen } = match;
  const value = field.many === true ? appendOnce(card.fields[name], chosen) : chosen;
  const picks = card.picks.map((one) => (one === choice ? { ...one, chosen } : one));
  return { ...edited(card), fields: { ...card.fields, [name]: value }, picks };
}
