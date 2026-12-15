import { canConfirm, missingFields, type Account, type Candidate, type Card, type ComposerEvent, type Decision, type GenuiConfig, type JsonObject, type JsonValue, type Source, type Stage, type StepName } from "../core";
import type { LookAlikeProps } from "./look-alike";

export type CardView = {
  action: string;
  label: string;
  props: Omit<LookAlikeProps, "size">;
  picks: Record<string, Candidate[]>;
  missing: string[];
  canConfirm: boolean;
  filling: boolean;
  stage: Stage;
  account: Account | null;
  offer: string | null;
  result: JsonValue | null;
  error: string | null;
};
export type DecisionLine = { action: string; p1: number; margin: number; source: Source; model: string | null; steps: { step: StepName; ms: number }[] };

export const present = (patch: Partial<JsonObject>): JsonObject =>
  Object.fromEntries(Object.entries(patch).filter((entry): entry is [string, JsonValue] => entry[1] !== undefined));

export function cardView(card: Card, config: GenuiConfig, dispatch: (event: ComposerEvent) => void): CardView {
  return {
    action: card.action,
    label: config.actions[card.action]?.label ?? card.action,
    props: {
      fields: card.fields,
      context: card.context,
      set: (patch) => { dispatch({ type: "set", patch: present(patch) }); },
      mode: card.stage === "done" ? "record" : "compose",
    },
    picks: card.picks,
    missing: missingFields(card, config),
    canConfirm: canConfirm(card, config),
    filling: card.fill?.status === "filling",
    stage: card.stage,
    account: card.account,
    offer: card.offer,
    result: card.result,
    error: card.error,
  };
}

export function lineOf(decision: Decision | null, card: Card | null): DecisionLine | null {
  if (!decision) return null;
  const p1 = decision.probabilities[decision.action] ?? 0;
  const others = Object.entries(decision.probabilities).filter(([id]) => id !== decision.action);
  const p2 = Math.max(0, ...others.map(([, p]) => p));
  return { action: decision.action, p1, margin: p1 - p2, source: decision.source, model: decision.model, steps: card?.fill?.steps ?? [] };
}
