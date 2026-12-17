/* Copyright (c) 2026 Shapeshift contributors. MIT License. */
import { useMemo, useReducer, useRef, useState, type RefObject } from "react";
import {
  attachment,
  canConfirm,
  correctable,
  fillWanted,
  initialComposer,
  keyIntent,
  messageEndsOnClear,
  normalise,
  reduce,
  type Candidate,
  type ComposerEvent,
  type ComposerState,
  type CorrectionStore,
  type Decision,
  type GenuiConfig,
  type JsonObject,
  type UiState,
} from "../core";
import { cardView, lineOf, type CardView, type DecisionLine } from "./card-view";
import { newId } from "./id";
import { localCorrections } from "./local-store";
import { TransportError, type OnError, type Transport } from "./transport";
import { useCardContext } from "./use-card-context";
import { useDecide, type Decider } from "./use-decide";
import { useFill } from "./use-fill";

export type Attached = { action: string; fields: JsonObject; chosenBy: "person" | "app" };
export type ComposerOptions = {
  config: GenuiConfig;
  transport: Transport;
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
  review: () => void;
  confirm: () => void;
  sendToAgent: () => void;
  dismiss: () => void;
  force: (action: string) => void;
  pick: (field: string, candidate: Candidate) => void;
};

type Ctx = {
  state: ComposerState;
  view: ComposerState;
  options: ComposerOptions;
  dispatch: (event: ComposerEvent) => void;
  decider: Decider;
  store: CorrectionStore;
  messageId: string;
  timeZone: string;
  lastKey: RefObject<number>;
  newMessage(): void;
};

const INPUT: UiState = { kind: "input" };
const RUN_FAILED = "The action did not run.";
const MAY_HAVE_RUN = "The action may have run. Check before you try again.";
const live = (view: ComposerState) => (view.dismissed || !view.card || view.card.stage === "running" || view.card.stage === "done" ? null : view.card);

function lost(error: unknown): boolean {
  if (!(error instanceof TransportError)) return true;
  return error.status >= 500 || error.status === 408 || error.code === "bad_response";
}

function remember(c: Ctx, text: string, action: string): void {
  if (!correctable(text)) return;
  c.store.save(normalise(text), action).then(
    () => {
      c.decider.reload();
    },
    (error: unknown) => {
      c.options.onError?.("corrections", error);
    },
  );
}

function observe(c: Ctx, decision: Decision, outcome: "sent" | "left"): void {
  const { action, probabilities, source, model } = decision;
  const event = { messageId: c.messageId, action, probabilities, source, model, outcome };
  c.options.transport.observe(event, { signal: new AbortController().signal, messageId: c.messageId, timeZone: c.timeZone }).catch((error: unknown) => {
    c.options.onError?.("observe", error);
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

function open(c: Ctx): void {
  if (live(c.view)?.stage !== "shown") return;
  const event: ComposerEvent = { type: "opened", key: newId() };
  c.dispatch(event);
  const wanted = fillWanted(reduce(c.state, event, c.options.config), c.options.config);
  if (wanted?.now) c.dispatch({ type: "fillStarted", text: wanted.text, action: wanted.action });
}

async function confirm(c: Ctx): Promise<void> {
  const card = live(c.view);
  if (!card?.key || !canConfirm(card, c.options.config)) return;
  const text = card.text ?? c.state.text;
  c.decider.cancel();
  if (card.chosenBy === "person") remember(c, text, card.action);
  c.dispatch({ type: "confirmed" });
  const request = { action: card.action, fields: card.fields, key: card.key, text };
  const ran = await c.options.transport.run(request, { signal: new AbortController().signal, messageId: c.messageId, timeZone: c.timeZone }).then(
    (answer) => ({ answer }),
    (error: unknown) => {
      c.options.onError?.("run", error);
      return lost(error) ? { answer: { ok: false as const, error: MAY_HAVE_RUN }, mayHaveRun: true } : { answer: { ok: false as const, error: RUN_FAILED } };
    },
  );
  c.dispatch({ type: "ran", ...ran });
  if (ran.answer.ok) c.newMessage();
}

function submit(c: Ctx, attach: boolean): void {
  const { state, options } = c;
  const attached = attach ? attachment(c.view) : null;
  if (attached?.chosenBy === "person") remember(c, state.text, attached.action);
  c.decider.cancel();
  if (options.shadow) {
    const decided = state.decision ? Promise.resolve(state.decision) : c.decider.now(state.text);
    void decided.then((decision) => {
      if (decision) observe(c, decision, "sent");
    });
  }
  options.onSend(state.text, attached);
  c.dispatch({ type: "sent" });
  c.newMessage();
}

function keyDown(c: Ctx, event: ComposerKey, popover: boolean): void {
  const composing = event.isComposing === true || event.nativeEvent?.isComposing === true || event.keyCode === 229;
  const info = { key: event.key, mod: event.metaKey || event.ctrlKey, shift: event.shiftKey, composing, popover };
  const intent = keyIntent(info, c.view, c.options.config);
  if (intent !== null || (info.key === "Enter" && !info.shift && !composing && !popover)) event.preventDefault();
  if (intent === "open") open(c);
  if (intent === "confirm") void confirm(c);
  if (intent === "send" || intent === "sendToAgent") submit(c, intent === "sendToAgent");
  if (intent === "dismiss") c.dispatch({ type: "dismissed" });
  if (intent === "promote") c.dispatch({ type: "promoted" });
}

function sendToAgent(c: Ctx): void {
  if (live(c.view)) submit(c, true);
}

function force(c: Ctx, action: string): void {
  c.decider.forget(c.state.text);
  const stage = live(c.view)?.stage;
  const event: ComposerEvent = stage === "open" || stage === "failed" ? { type: "forced", action, key: newId() } : { type: "forced", action };
  c.dispatch(event);
  const wanted = fillWanted(reduce(c.state, event, c.options.config), c.options.config);
  if (wanted?.now) c.dispatch({ type: "fillStarted", text: wanted.text, action: wanted.action });
}

function handlers(ctx: () => Ctx): Omit<Composer, "text" | "ui" | "card" | "line"> {
  return {
    setText(text) {
      typeText(ctx(), text);
    },
    onKeyDown(event, popover) {
      keyDown(ctx(), event, popover ?? false);
    },
    review() {
      open(ctx());
    },
    confirm() {
      void confirm(ctx());
    },
    sendToAgent() {
      sendToAgent(ctx());
    },
    dismiss() {
      ctx().dispatch({ type: "dismissed" });
    },
    force(action) {
      force(ctx(), action);
    },
    pick(field, candidate) {
      ctx().dispatch({ type: "picked", field, candidate });
    },
  };
}

function useStore(options: ComposerOptions): CorrectionStore {
  const { corrections } = options;
  const { org, user } = options.who;
  return useMemo(() => corrections ?? localCorrections({ org, user }), [corrections, org, user]);
}

export function useComposer(options: ComposerOptions): Composer {
  const { config, transport, shadow = false } = options;
  const [state, dispatch] = useReducer((current: ComposerState, event: ComposerEvent) => reduce(current, event, config), initialComposer);
  const [messageId, setMessageId] = useState(newId);
  const lastKey = useRef(0);
  const store = useStore(options);
  const timeZone = options.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const decider = useDecide({ config, transport, store, dispatch, messageId, timeZone, who: options.who, onError: options.onError });
  const view = shadow ? { ...state, card: null, dismissed: true } : state;
  useFill({ state, config, transport, dispatch, messageId, timeZone, lastKey, enabled: !shadow, onError: options.onError });
  const card = view.dismissed ? null : view.card;
  useCardContext(card, card ? config.actions[card.action] : undefined, transport, dispatch, messageId, timeZone, options.onError);
  const newMessage = () => {
    setMessageId(newId());
  };
  const ctx = (): Ctx => ({ state, view, options, dispatch, decider, store, messageId, timeZone, lastKey, newMessage });
  return {
    text: state.text,
    ui: view.dismissed ? INPUT : view.memory.ui,
    card: card ? cardView(card, config, dispatch) : null,
    line: shadow ? null : lineOf(state),
    ...handlers(ctx),
  };
}
