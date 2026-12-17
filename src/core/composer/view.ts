import { fillTarget } from "../decide";
import { validField } from "../fields";
import type { JsonObject, JsonValue } from "../json";
import { thresholdsFor } from "../thresholds";
import type { ActionSpec, GenuiConfig } from "../types";
import type { Card, ComposerState } from "./state";

const visible = (state: ComposerState) => (state.dismissed ? null : state.card);

export function canConfirm(card: Card, config: GenuiConfig): boolean {
  if (card.stage !== "open" && card.stage !== "failed") return false;
  const spec = config.actions[card.action];
  if (!spec || card.picks.some((choice) => choice.chosen === null)) return false;
  if (Object.keys(card.fields).some((name) => !Object.hasOwn(spec.fields, name))) return false;
  return Object.entries(spec.fields).every(([name, field]) => validField(field, card.fields[name]));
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
