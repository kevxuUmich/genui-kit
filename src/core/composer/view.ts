import { fillTarget } from "../decide";
import { canonicalJson, type JsonObject, type JsonValue } from "../json";
import { thresholdsFor } from "../thresholds";
import type { ActionSpec, GenuiConfig } from "../types";
import { missingFields } from "./card";
import type { Card, ComposerState } from "./state";

const visible = (state: ComposerState) => (state.dismissed ? null : state.card);

export function canConfirm(card: Card, config: GenuiConfig): boolean {
  if (card.stage !== "open" && card.stage !== "failed") return false;
  return Object.keys(card.picks).length === 0 && missingFields(card, config).length === 0;
}

export function fillWanted(state: ComposerState, config: GenuiConfig): { text: string; action: string; now: boolean } | null {
  const card = visible(state);
  if (!card || !state.text.trim() || card.fill?.text === state.text) return null;
  const want = (now: boolean) => ({ text: state.text, action: card.action, now });
  if (card.stage === "open" || card.stage === "failed") return want(card.fill === null);
  if (card.stage !== "shown") return null;
  const ui = state.memory.ui;
  if (ui.kind === "committed" && ui.forced === true && ui.action === card.action) return want(false);
  if (!state.decision) return null;
  return fillTarget(state.memory, state.decision, thresholdsFor(config, state.decision)) === card.action ? want(false) : null;
}

function queryOf(spec: ActionSpec | undefined, fields: JsonObject): JsonValue | null {
  if (!spec?.contextQuery) return null;
  try {
    return spec.contextQuery(fields) ?? null;
  } catch {
    return null;
  }
}

export function contextWanted(state: ComposerState, config: GenuiConfig): { action: string; query: JsonValue | null } | null {
  const card = visible(state);
  if (!card || card.stage === "running" || card.stage === "done") return null;
  const query = queryOf(config.actions[card.action], card.fields);
  if (card.asked && canonicalJson(card.asked.query) === canonicalJson(query)) return null;
  return { action: card.action, query };
}

export function attachment(state: ComposerState): { action: string; fields: JsonObject; chosenBy: "person" | "app" } | null {
  const card = visible(state);
  return card ? { action: card.action, fields: card.fields, chosenBy: card.chosenBy } : null;
}
