import { changedSubstantially, decide, force, initialMemory, pinChallenge, promote, rawState, type UiState } from "../decide";
import { canonicalJson, type JsonValue } from "../json";
import type { Reason } from "../policy";
import { uncertainRun } from "../protocol";
import { thresholdsFor } from "../thresholds";
import type { Decision, GenuiConfig, Thresholds } from "../types";
import { applyLine, invalidateFill, newCard, pick, setFields, shelved } from "./card";
import { initialComposer, type Card, type ComposerEvent, type ComposerState } from "./state";
import { canConfirm } from "./view";

const editable = (card: Card | null): card is Card => card !== null && card.stage !== "running" && card.stage !== "done" && card.errorCode !== "may_have_run";
const sameQuery = (a: JsonValue | null, b: JsonValue | null) => canonicalJson(a) === canonicalJson(b);
const withCard = (state: ComposerState, card: Card): ComposerState => ({ ...state, card });

function reconcile(state: ComposerState): ComposerState {
  const { card, memory } = state;
  if (state.dismissed || (card && card.stage !== "shown")) return state;
  const ui = memory.ui;
  const target = ui.kind === "committed" ? ui.action : null;
  if ((card?.action ?? null) === target) return state;
  const shelf = card ? { ...state.shelf, [card.action]: shelved(card) } : state.shelf;
  if (target === null) return { ...state, card: null, shelf };
  const { [target]: back, ...rest } = shelf;
  const chosenBy = ui.kind === "committed" && ui.forced === true ? "person" : "app";
  return { ...state, shelf: rest, card: { ...(back ?? newCard(target, chosenBy)), chosenBy } };
}

export function messageEndsOnClear(state: ComposerState): boolean {
  const stage = state.card?.stage;
  return stage !== "open" && stage !== "failed" && stage !== "running";
}

function revised(card: Card | null): Card | null {
  if (!editable(card)) return card;
  const next = { ...invalidateFill(card), alone: false };
  return next.stage === "failed" ? { ...next, stage: "open", text: null, error: null, errorCode: null } : next;
}

function typed(state: ComposerState, text: string): ComposerState {
  if (state.card?.stage === "done") return { ...initialComposer, text };
  if (text === state.text) return state;
  if (!text.trim() && messageEndsOnClear(state)) return { ...initialComposer, text };
  const next: ComposerState = { ...state, text, decision: null, local: null, card: revised(state.card) };
  return text.trim() ? next : reconcile({ ...next, memory: initialMemory });
}

function offerFrom(state: ComposerState, card: Card, raw: UiState): ComposerState {
  if (raw.kind !== "committed") return state;
  const offer = raw.action === card.action ? null : raw.action;
  return offer === card.offer ? state : withCard(state, { ...card, offer });
}

function pinOffer(state: ComposerState, decision: Decision, t: Thresholds): ComposerState {
  const pinned = state.decision?.action;
  const challenge = pinned === undefined ? null : pinChallenge(pinned, decision, t);
  return challenge && state.card ? withCard(state, { ...state.card, offer: challenge[1] }) : state;
}

function replaced(state: ComposerState, text: string, t: Thresholds): boolean {
  const before = state.decidedText;
  if (before === null || state.memory.forcedText !== null || text.startsWith(before) || before.startsWith(text)) return false;
  return changedSubstantially(before, text, t.forcedChangeRatio);
}

function decided(state: ComposerState, text: string, decision: Decision, config: GenuiConfig): ComposerState {
  if (text !== state.text) return state;
  const t = thresholdsFor(config, decision);
  const modelText = decision.source === "model" ? text : decision.source === "offline" ? null : state.modelText;
  const local = decision.source === "user" || decision.source === "pin" ? decision.source : null;
  if (local === null) {
    const sameRequest = state.modelText !== null && !changedSubstantially(state.modelText, text, t.forcedChangeRatio);
    if (decision.source === "offline" && sameRequest) return state;
    if (state.local === "user") return { ...state, modelText };
    if (state.local === "pin") return pinOffer({ ...state, modelText }, decision, t);
  }
  const memory = decide(replaced(state, text, t) ? initialMemory : state.memory, decision, text, t);
  const next: ComposerState = { ...state, decision, last: decision, memory, local, modelText, decidedText: text };
  if (next.card && next.card.stage !== "shown") return offerFrom(next, next.card, rawState(decision, t));
  return reconcile(next.card?.offer ? withCard(next, { ...next.card, offer: null }) : next);
}

function forced(state: ComposerState, event: Extract<ComposerEvent, { type: "forced" }>, config: GenuiConfig): ComposerState {
  const { action, key } = event;
  if (!Object.hasOwn(config.actions, action) || state.card?.stage === "running" || state.card?.errorCode === "may_have_run") return state;
  const memory = force(action, state.text);
  const card = state.card;
  if (card?.action === action) return { ...state, memory, dismissed: false, card: { ...card, chosenBy: "person", offer: null } };
  const next = reconcile({ ...state, memory, dismissed: false, card: card ? shelved(card) : null });
  const wasOpen = card?.stage === "open" || card?.stage === "failed";
  return wasOpen && key !== undefined && next.card ? withCard(next, { ...next.card, stage: "open", key }) : next;
}

function promoted(state: ComposerState): ComposerState {
  if (state.dismissed || state.memory.ui.kind !== "ghost") return state;
  return reconcile({ ...state, memory: promote(state.memory) });
}

function opened(state: ComposerState, { key, alone }: Extract<ComposerEvent, { type: "opened" }>): ComposerState {
  if (state.dismissed) return state;
  const next = state.card ? state : promoted(state);
  const card = next.card;
  if (!card || card.stage !== "shown") return next;
  return withCard(next, { ...card, stage: "open", key, alone: alone === card.action, fill: card.fill?.text === next.text ? card.fill : null });
}

function fillStarted(state: ComposerState, text: string, action: string): ComposerState {
  const card = state.card;
  if (!card || (card.stage !== "shown" && card.stage !== "open") || card.action !== action || text !== state.text) return state;
  return withCard(state, { ...invalidateFill(card), fill: { text, status: "filling", set: [], steps: [] } });
}

function filling(state: ComposerState, text: string, action: string) {
  const card = state.card;
  const fill = card?.fill;
  if (!card || !fill || card.action !== action || text !== state.text || fill.text !== text || fill.status !== "filling") return null;
  return { card, fill };
}

function fillLine(state: ComposerState, event: Extract<ComposerEvent, { type: "fillLine" }>, config: GenuiConfig): ComposerState {
  const live = filling(state, event.text, event.action);
  const spec = config.actions[event.action];
  return live && spec ? withCard(state, applyLine(live.card, live.fill, event.line, spec)) : state;
}

function fillCut(state: ComposerState, text: string, action: string): ComposerState {
  const live = filling(state, text, action);
  return live ? withCard(state, { ...live.card, fill: { ...live.fill, status: "cut" } }) : state;
}

function context(state: ComposerState, event: Extract<ComposerEvent, { type: `context${string}` }>): ComposerState {
  const card = state.card;
  if (!card) return state;
  if (event.type === "contextAsked") return withCard(state, { ...card, asked: { query: event.query } });
  if (!card.asked || !sameQuery(card.asked.query, event.query)) return state;
  if (event.type === "contextFailed") return withCard(state, { ...card, context: undefined });
  return withCard(state, { ...card, context: event.answer.context ?? undefined, account: event.answer.account });
}

function edit(state: ComposerState, event: Extract<ComposerEvent, { type: "set" | "picked" }>, config: GenuiConfig): ComposerState {
  const card = state.card;
  const spec = card ? config.actions[card.action] : undefined;
  if (!editable(card) || !spec) return state;
  return withCard(state, event.type === "set" ? setFields(card, event.patch, spec) : pick(card, event, spec));
}

function confirmed(state: ComposerState, config: GenuiConfig): ComposerState {
  const card = state.card;
  if (!card || !canConfirm(card, config)) return state;
  const fill = card.fill?.status === "filling" ? { ...card.fill, status: "cut" as const } : card.fill;
  return withCard(state, { ...card, stage: "running", alone: false, error: null, errorCode: card.errorCode === "may_have_run" ? card.errorCode : null, fill, text: card.text ?? state.text });
}

function refused(state: ComposerState, card: Card, reasons: Reason[]): ComposerState {
  const back: Card = { ...card, stage: "open", text: null, refused: reasons, errorCode: null };
  return withCard(state, state.text === card.text ? back : invalidateFill(back));
}

function ran(state: ComposerState, event: Extract<ComposerEvent, { type: "ran" }>, config: GenuiConfig): ComposerState {
  const card = state.card;
  if (card?.stage !== "running") return state;
  if (event.answer.ok) {
    const text = state.text === card.text ? "" : state.text;
    const undo = config.actions[card.action]?.undo === "binding" ? "ready" : "none";
    return { ...state, text, card: { ...card, stage: "done", undo, result: event.answer.result, error: null, errorCode: null } };
  }
  const unknown = event.mayHaveRun === true || (event.answer.mayHaveRun ?? (card.errorCode === "may_have_run"));
  if (!unknown && event.answer.reasons) return refused(state, card, event.answer.reasons);
  const error = unknown ? uncertainRun.error : event.answer.error;
  return withCard(state, { ...card, stage: "failed", error, errorCode: unknown ? "may_have_run" : "did_not_run" });
}

function undoing(state: ComposerState): ComposerState {
  const card = state.card;
  return card?.undo === "ready" || card?.undo === "failed" ? withCard(state, { ...card, undo: "undoing" }) : state;
}

function undid(state: ComposerState, { key, ok }: Extract<ComposerEvent, { type: "undid" }>): ComposerState {
  const card = state.card;
  return card?.undo === "undoing" && card.key === key ? withCard(state, { ...card, undo: ok ? "undone" : "failed" }) : state;
}

function dismissed(state: ComposerState): ComposerState {
  const card = state.card;
  if (card?.stage === "running") return state;
  if (card?.stage === "done") return { ...initialComposer, text: state.text };
  return { ...state, dismissed: true, card: null, shelf: card ? { ...state.shelf, [card.action]: shelved(card) } : state.shelf };
}

export function reduce(state: ComposerState, event: ComposerEvent, config: GenuiConfig): ComposerState {
  switch (event.type) {
    case "typed":
      return typed(state, event.text);
    case "decided":
      return decided(state, event.text, event.decision, config);
    case "forced":
      return forced(state, event, config);
    case "promoted":
      return promoted(state);
    case "opened":
      return opened(state, event);
    case "fillStarted":
      return fillStarted(state, event.text, event.action);
    case "fillLine":
      return fillLine(state, event, config);
    case "fillCut":
      return fillCut(state, event.text, event.action);
    case "contextAsked":
    case "contextAnswered":
    case "contextFailed":
      return context(state, event);
    case "set":
    case "picked":
      return edit(state, event, config);
    case "confirmed":
      return confirmed(state, config);
    case "ran":
      return ran(state, event, config);
    case "undoing":
      return undoing(state);
    case "undid":
      return undid(state, event);
    case "sent":
      return initialComposer;
    case "dismissed":
      return dismissed(state);
  }
}
