/* Copyright (c) 2026 Shapeshift contributors. MIT License. */
import { useMemo, useRef, type RefObject } from "react";
import {
  attachment,
  correctable,
  draftFor,
  fillWanted,
  keyIntent,
  messageEndsOnClear,
  normalise,
  reduce,
  type Candidate,
  type Card,
  type ComposerEvent,
  type ComposerState,
  type CorrectionStore,
  type Decision,
  type GenuiConfig,
  type JsonObject,
  type KeyInfo,
  type KeyIntent,
  type RunAnswer,
  type UiState,
} from "../core";
import { readyAlone } from "../core/composer/view";
import { cardView, lineOf, type CardView, type DecisionLine } from "./card-view";
import { newId } from "./id";
import { localCorrections } from "./local-store";
import { runFailure, type AllowanceTransport, type OnError, type Transport } from "./transport";
import { useCardContext } from "./use-card-context";
import { useComposerSession } from "./use-composer-session";
import { useDecide, type Decider } from "./use-decide";
import { useFill } from "./use-fill";
import { useRunAlone } from "./use-run-alone";

export type Attached = { action: string; fields: JsonObject; chosenBy: "person" | "app" };
export type ComposerOptions = {
  config: GenuiConfig;
  transport: Transport & Partial<Pick<AllowanceTransport, "undo">>;
  who: { org: string; user: string };
  corrections?: CorrectionStore;
  shadow?: boolean;
  timeZone?: string;
  onSend(text: string, attached: Attached | null): void;
  onError?: OnError;
};
export type ComposerKey = {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean | undefined;
  keyCode?: number | undefined;
  nativeEvent?: { isComposing?: boolean | undefined } | undefined;
  preventDefault(): void;
};
export type Composer = {
  text: string;
  setText: (text: string) => void;
  ui: UiState;
  card: CardView | null;
  line: DecisionLine | null;
  onKeyDown: (event: ComposerKey, popover?: boolean) => void;
  act: () => void;
  review: () => void;
  confirm: () => void;
  undo: () => void;
  sendToAgent: () => void;
  dismiss: () => void;
  force: (action: string) => void;
  pick: (field: string, candidate: Candidate, query?: string) => void;
};

type Ctx = ReturnType<typeof useComposerSession> & {
  view: ComposerState;
  alone: boolean;
  options: ComposerOptions;
  decider: Decider;
  store: CorrectionStore;
  timeZone: string;
  lastKey: RefObject<number>;
};

const INPUT: UiState = { kind: "input" };
const ENTER: KeyInfo = { key: "Enter", mod: false, shift: false, composing: false, popover: false };
const live = (view: ComposerState) => (view.dismissed || !view.card || view.card.stage === "running" || view.card.stage === "done" ? null : view.card);

function remember(c: Ctx, text: string, action: string): void {
  if (!correctable(text)) return;
  c.store.save(normalise(text), action).then(
    () => {
      if (c.active()) c.decider.reload();
    },
    (error: unknown) => {
      if (c.active()) c.options.onError?.("corrections", error);
    },
  );
}

function observe(c: Ctx, decision: Decision, outcome: "sent" | "left"): void {
  const { action, probabilities, source, model } = decision;
  const event = { messageId: c.messageId, action, probabilities, source, model, outcome };
  c.options.transport.observe(event, sending(c)).catch((error: unknown) => {
    if (c.active()) c.options.onError?.("observe", error);
  });
}

function typeText(c: Ctx, text: string): void {
  const { state } = c;
  if (!text.trim() && state.text.trim() && messageEndsOnClear(state)) {
    if (c.options.shadow && state.decision) observe(c, state.decision, "left");
    c.newMessage();
  }
  c.lastKey.current = Date.now();
  c.dispatch({ type: "typed", text });
  c.decider.type(text);
}

function open(c: Ctx, alone: boolean): void {
  const card = live(c.view);
  if (card?.stage !== "shown") return;
  const event: ComposerEvent = { type: "opened", key: newId(), alone: alone ? card.action : undefined };
  c.dispatch(event);
  const wanted = fillWanted(reduce(c.state, event, c.options.config), c.options.config);
  if (wanted?.now) c.dispatch({ type: "fillStarted", text: wanted.text, action: wanted.action });
}

const sending = (c: Ctx) => ({ signal: new AbortController().signal, messageId: c.messageId, timeZone: c.timeZone });

async function confirm(c: Ctx, auto?: true): Promise<void> {
  const card = live(c.view);
  if (!card?.key || !c.dispatch({ type: "confirmed" }, (now) => now.text === c.state.text && now.card === c.state.card)) return;
  const text = card.text ?? c.state.text;
  c.decider.cancel();
  if (card.chosenBy === "person") remember(c, text, card.action);
  const check = card.errorCode === "may_have_run" ? { checkOnly: true as const } : {};
  const request = { action: card.action, fields: card.fields, key: card.key, text, ...check, ...(auto && { auto }) };
  let answer: RunAnswer;
  try {
    answer = await c.options.transport.run(request, sending(c));
  } catch (error) {
    answer = runFailure(error);
    if (c.active()) c.options.onError?.("run", error);
  }
  c.dispatch({ type: "ran", answer });
  if (answer.ok) c.newMessage();
}

async function undo(c: Ctx): Promise<void> {
  const { card } = c.view;
  const { transport, onError } = c.options;
  if (!card?.key || !transport.undo || !c.dispatch({ type: "undoing" })) return;
  const { action, key } = card;
  let ok = false;
  try {
    const answer = await transport.undo({ action, key }, sending(c));
    if (!answer.ok) throw new Error(answer.error);
    ok = true;
  } catch (error) {
    if (c.active()) onError?.("undo", error);
  }
  c.dispatch({ type: "undid", key, ok });
}

const choices = (card: Card | null) => [card?.stage, card?.action, card?.mine, ...(card?.picks ?? []).flatMap((pick) => pick.chosen ?? [])];

function sameChoices(now: Card | null, seen: Card | null): boolean {
  const [current, before] = [choices(now), choices(seen)];
  return current.length === before.length && current.every((one, at) => one === before[at]);
}

function submit(c: Ctx, attach: boolean): void {
  const { state, options } = c;
  const attached = attach ? attachment(c.view) : null;
  if (!c.dispatch({ type: "sent" }, (now) => now.text === state.text && (!attached || sameChoices(now.card, state.card)))) return;
  if (attached?.chosenBy === "person") remember(c, state.text, attached.action);
  c.decider.cancel();
  if (options.shadow) {
    const decided = state.decision ? Promise.resolve(state.decision) : c.decider.now(state.text);
    void decided.then((decision) => {
      if (decision && c.active()) observe(c, decision, "sent");
    });
  }
  options.onSend(state.text, attached);
  c.newMessage();
}

function perform(c: Ctx, intent: KeyIntent | null): void {
  if (intent === "open") open(c, c.alone);
  if (intent === "confirm") void confirm(c);
  if (intent === "send" || intent === "sendToAgent") submit(c, intent === "sendToAgent");
  if (intent === "dismiss") c.dispatch({ type: "dismissed" });
  if (intent === "promote") c.dispatch({ type: "promoted" });
}

function keyDown(c: Ctx, event: ComposerKey, popover = false): void {
  const composing = event.isComposing === true || event.nativeEvent?.isComposing === true || event.keyCode === 229;
  const info = { key: event.key, mod: event.metaKey || event.ctrlKey, shift: event.shiftKey, composing, popover };
  const intent = keyIntent(info, c.view, c.options.config);
  if (intent !== null || (info.key === "Enter" && !info.shift && !composing && !popover)) event.preventDefault();
  perform(c, intent);
}

function sendToAgent(c: Ctx): void {
  const card = live(c.view);
  if (card && card.errorCode !== "may_have_run") submit(c, true);
}

function force(c: Ctx, action: string): void {
  c.decider.forget(c.state.text);
  const stage = live(c.view)?.stage;
  const event: ComposerEvent = stage === "open" || stage === "failed" ? { type: "forced", action, key: newId() } : { type: "forced", action };
  c.dispatch(event);
  const wanted = fillWanted(reduce(c.state, event, c.options.config), c.options.config);
  if (wanted?.now) c.dispatch({ type: "fillStarted", text: wanted.text, action: wanted.action });
}

function handlers(current: () => Ctx): Omit<Composer, "text" | "ui" | "card" | "line"> {
  const handle = <Args extends unknown[]>(act: (ctx: Ctx, ...args: Args) => void) => (...args: Args) => {
    const ctx = current();
    if (ctx.active()) act(ctx, ...args);
  };
  return {
    setText: handle(typeText),
    onKeyDown: handle(keyDown),
    act: handle((ctx) => { perform(ctx, keyIntent(ENTER, ctx.view, ctx.options.config)); }),
    review: handle((ctx) => { open(ctx, false); }),
    confirm: handle((ctx) => { void confirm(ctx); }),
    undo: handle((ctx) => { void undo(ctx); }),
    sendToAgent: handle(sendToAgent),
    dismiss: handle((ctx) => { ctx.dispatch({ type: "dismissed" }); }),
    force: handle(force),
    pick: handle((ctx, field, candidate, query) => { ctx.dispatch({ type: "picked", field, candidate, query }); }),
  };
}

function useStore(options: ComposerOptions): CorrectionStore {
  const { corrections } = options;
  const { org, user } = options.who;
  return useMemo(() => corrections ?? localCorrections({ org, user }), [corrections, org, user]);
}

export function useComposer(options: ComposerOptions): Composer {
  const { config, transport, shadow = false } = options;
  const session = useComposerSession(config, options.who);
  const { state, dispatch, messageId } = session;
  const lastKey = useRef(0);
  const store = useStore(options);
  const timeZone = options.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const decider = useDecide({ config, transport, store, dispatch, messageId, timeZone, who: options.who, onError: options.onError });
  const view = shadow ? { ...state, card: null, dismissed: true } : state;
  useFill({ state, config, transport, dispatch, messageId, timeZone, lastKey, enabled: !shadow, onError: options.onError });
  const card = view.dismissed ? null : view.card;
  const spec = card ? config.actions[card.action] : undefined;
  const pending = card && (!card.fill || card.fill.status === "stale" || (card.fill.status === "filling" && !card.fill.steps.length));
  const draft = useMemo(() => {
    if (!pending || !spec?.draft || !state.text.trim()) return undefined;
    try {
      return draftFor(spec, state.text, { now: new Date(), timeZone, locale: navigator.language })?.fields;
    } catch {
      return undefined;
    }
  }, [pending, spec, state.text, timeZone]);
  const preview = card && draft ? { ...card, fields: { ...draft, ...card.fields } } : card;
  useCardContext(preview, spec, transport, dispatch, messageId, timeZone, options.onError);
  const canUndo = transport.undo !== undefined;
  const shown = card ? cardView(card, config, dispatch, preview?.fields, canUndo) : null;
  const ctx = (): Ctx => ({ ...session, view, alone: shown?.runsAlone === true, options, decider, store, timeZone, lastKey });
  useRunAlone(readyAlone(view, config, canUndo), () => { void confirm(ctx(), true); });
  return {
    text: state.text,
    ui: view.dismissed ? INPUT : view.memory.ui,
    card: shown,
    line: shadow ? null : lineOf(state),
    ...handlers(ctx),
  };
}
