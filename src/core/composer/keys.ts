import type { GenuiConfig } from "../types";
import type { Card, ComposerState } from "./state";
import { canConfirm } from "./view";

export type KeyInfo = { key: string; mod: boolean; shift: boolean; composing: boolean; popover: boolean };
export type KeyIntent = "open" | "confirm" | "send" | "sendToAgent" | "dismiss" | "promote";

function enter(key: KeyInfo, card: Card | null, text: string, config: GenuiConfig): KeyIntent | null {
  if (key.shift) return null;
  if (!card || card.stage === "done") return text.trim() ? "send" : null;
  if (card.stage === "running") return null;
  if (key.mod) return card.errorCode === "may_have_run" ? null : "sendToAgent";
  if (card.stage === "shown") return "open";
  return canConfirm(card, config) ? "confirm" : null;
}

export function keyIntent(key: KeyInfo, state: ComposerState, config: GenuiConfig): KeyIntent | null {
  if (key.composing || key.popover) return null;
  const card = state.dismissed ? null : state.card;
  const suggesting = !state.dismissed && (state.memory.ui.kind === "ghost" || state.memory.ui.kind === "choose");
  if (key.key === "Enter") return enter(key, card, state.text, config);
  if (key.key === "Escape") return (card && card.stage !== "running") || (!card && suggesting) ? "dismiss" : null;
  if (key.key === "Tab" && !key.shift && !key.mod) return !card && !state.dismissed && state.memory.ui.kind === "ghost" ? "promote" : null;
  return null;
}
