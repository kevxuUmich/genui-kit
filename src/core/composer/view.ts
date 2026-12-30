import { fillTarget } from "../decide";
import { validField } from "../fields";
import type { JsonObject, JsonValue } from "../json";
import { effectsOf, judge, type Reason } from "../policy";
import { thresholdsFor } from "../thresholds";
import type { ActionSpec, GenuiConfig } from "../types";
import type { Card, ComposerState } from "./state";

const visible = (state: ComposerState) => (state.dismissed ? null : state.card);

export function canConfirm(card: Card, config: GenuiConfig): boolean {
  if (card.stage !== "open" && card.stage !== "failed") return false;
  const spec = config.actions[card.action];
  if (!spec || card.picks.some((choice) => choice.chosen === null)) return false;
  if (Object.keys(card.fields).some((name) => !Object.hasOwn(spec.fields, name))) return false;
  return Object.entries(spec.fields).every(([name, field]) => validField(field, card.fields[name], card.fields));
}

export function reasonsToAsk(card: Card, config: GenuiConfig, canUndo: boolean): Reason[] {
  const spec = config.actions[card.action];
  const arriving = card.fill === null || card.fill.status === "filling" || card.fill.status === "stale";
  const known = effectsOf(spec, card.fields);
  const question = spec?.effects && arriving
    ? { spec: { ...spec, fields: {} }, fields: {}, effects: known ?? {} }
    : { spec, fields: card.fields, effects: known };
  const verdict = judge({ ...question, action: card.action, allowances: [] });
  if (verdict.act === "ask") return verdict.reasons;
  return spec?.undo === "binding" && !canUndo ? [{ kind: "irreversible" }] : [];
}

export const runsAlone = (card: Card, config: GenuiConfig, canUndo: boolean): boolean =>
  card.refused === null && card.fill?.status !== "cut" && reasonsToAsk(card, config, canUndo).length === 0;

export function readyAlone(state: ComposerState, config: GenuiConfig, canUndo: boolean): Card | null {
  const card = visible(state);
  if (!card?.alone || card.fill?.status !== "done" || card.fill.text !== state.text) return null;
  return canConfirm(card, config) && runsAlone(card, config, canUndo) ? card : null;
}

export function fillWanted(state: ComposerState, config: GenuiConfig): { text: string; action: string; now: boolean } | null {
  const card = visible(state);
  if (!card || !state.text.trim() || (card.fill?.text === state.text && card.fill.status !== "stale")) return null;
  const want = (now: boolean) => ({ text: state.text, action: card.action, now });
  if (card.stage === "open") return want(card.fill === null);
  if (card.stage !== "shown") return null;
  const ui = state.memory.ui;
  if (ui.kind === "committed" && ui.forced === true && ui.action === card.action) return want(false);
  if (!state.decision) return null;
  return fillTarget(state.memory, state.decision, thresholdsFor(config, state.decision)) === card.action ? want(false) : null;
}

export function contextQueryOf(spec: ActionSpec | undefined, fields: JsonObject): JsonValue | null {
  if (!spec?.contextQuery) return null;
  try {
    return spec.contextQuery(fields) ?? null;
  } catch {
    return null;
  }
}

export function attachment(state: ComposerState): { action: string; fields: JsonObject; chosenBy: "person" | "app" } | null {
  const card = visible(state);
  return card ? { action: card.action, fields: card.fields, chosenBy: card.chosenBy } : null;
}
