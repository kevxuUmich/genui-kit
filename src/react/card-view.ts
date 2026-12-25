import { canConfirm, missingFields, type Account, type Candidate, type Card, type ComposerEvent, type ComposerState, type GenuiConfig, type JsonObject, type JsonValue, type Reason, type RunErrorCode, type Source, type Stage, type StepName } from "../core";
import { reasonsToAsk, runsAlone } from "../core/composer/view";
import type { LookAlikeProps } from "./look-alike";

export type OpenPick = { field: string; query: string; candidates: Candidate[] };
export type CardView = {
  action: string;
  label: string;
  props: Omit<LookAlikeProps, "size">;
  picks: OpenPick[];
  missing: string[];
  canConfirm: boolean;
  filling: boolean;
  stage: Stage;
  account: Account | null;
  offer: string | null;
  result: JsonValue | null;
  error: string | null;
  errorCode: RunErrorCode | null;
  reasons: Reason[];
  runsAlone: boolean;
  undo: Card["undo"];
};
export type DecisionLine = {
  action: string;
  p1: number;
  margin: number;
  source: Source;
  model: string | null;
  steps: { step: StepName; ms: number }[];
  stale: boolean;
};

export const present = (patch: Partial<JsonObject>): JsonObject =>
  Object.fromEntries(Object.entries(patch).filter((entry): entry is [string, JsonValue] => entry[1] !== undefined));

export function cardView(card: Card, config: GenuiConfig, dispatch: (event: ComposerEvent) => void, fields = card.fields, canUndo = false): CardView {
  const judged = { ...card, fields };
  const reasons = card.refused?.length ? card.refused : reasonsToAsk(judged, config, canUndo);
  return {
    action: card.action,
    label: config.actions[card.action]?.label ?? card.action,
    props: {
      fields,
      context: card.context,
      set: (patch) => { dispatch({ type: "set", patch: present(patch) }); },
      mode: card.stage === "done" || card.stage === "running" || card.errorCode === "may_have_run" ? "record" : "compose",
    },
    picks: card.picks.filter((choice) => choice.chosen === null).map(({ field, query, candidates }) => ({ field, query, candidates })),
    missing: missingFields(card, config),
    canConfirm: canConfirm(card, config),
    filling: card.fill?.status === "filling",
    stage: card.stage,
    account: card.account,
    offer: card.offer,
    result: card.result,
    error: card.error,
    errorCode: card.errorCode,
    reasons: card.stage === "done" ? [] : reasons,
    runsAlone: runsAlone(judged, config, canUndo),
    undo: canUndo ? card.undo : "none",
  };
}

export function lineOf(state: ComposerState): DecisionLine | null {
  const decision = state.last;
  if (!decision) return null;
  const p1 = decision.probabilities[decision.action] ?? 0;
  const others = Object.entries(decision.probabilities).filter(([id]) => id !== decision.action);
  const p2 = Math.max(0, ...others.map(([, p]) => p));
  const steps = state.card?.fill?.steps ?? [];
  return { action: decision.action, p1, margin: p1 - p2, source: decision.source, model: decision.model, steps, stale: state.decision === null };
}
