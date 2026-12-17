import { useLayoutEffect, useRef } from "react";
import { LRU, normalise, resolveLocal, type ComposerEvent, type Correction, type CorrectionStore, type Decision, type GenuiConfig } from "../core";
import type { OnError, Transport } from "./transport";
import { useLatest } from "./use-latest";

const DECIDE_MS = 120;
const CACHED = 300;

type Pending = { timer: ReturnType<typeof setTimeout> | null; frame: number | null; controller: AbortController | null };
type Engine = { cache: LRU<string, Decision>; corrections: Correction[]; read: Promise<Correction[]> | null; pending: Pending };
type DecideOptions = {
  config: GenuiConfig;
  transport: Transport;
  store: CorrectionStore;
  dispatch: (event: ComposerEvent) => void;
  messageId: string;
  timeZone: string;
  who: { org: string; user: string };
  onError?: OnError | undefined;
};

export type Decider = {
  type(text: string): void;
  now(text: string): Promise<Decision | null>;
  cancel(): void;
  forget(text: string): void;
  reload(): void;
};

const createEngine = (): Engine => ({ cache: new LRU(CACHED), corrections: [], read: null, pending: { timer: null, frame: null, controller: null } });
const keyOf = (o: DecideOptions, text: string) => JSON.stringify([o.who.org, o.who.user, normalise(text)]);

function stop(pending: Pending): void {
  if (pending.timer !== null) clearTimeout(pending.timer);
  if (pending.frame !== null) cancelAnimationFrame(pending.frame);
  pending.controller?.abort();
  Object.assign(pending, { timer: null, frame: null, controller: null });
}

async function ask(o: DecideOptions, text: string, signal: AbortSignal, accept?: (decision: Decision) => void): Promise<Decision | null> {
  let decision: Decision;
  try {
    decision = await o.transport.decide(text, { signal, messageId: o.messageId, timeZone: o.timeZone });
  } catch (error) {
    if (!signal.aborted) o.onError?.("decide", error);
    return null;
  }
  if (signal.aborted) return null;
  accept?.(decision);
  return decision;
}

function later(engine: Engine, o: DecideOptions, text: string): void {
  const { pending } = engine;
  pending.timer = setTimeout(() => {
    const controller = new AbortController();
    Object.assign(pending, { timer: null, controller });
    void ask(o, text, controller.signal, (decision) => {
      pending.controller = null;
      if (decision.source === "model") engine.cache.set(keyOf(o, text), decision);
      o.dispatch({ type: "decided", text, decision });
    });
  }, DECIDE_MS);
}

function type(engine: Engine, o: DecideOptions, text: string): void {
  const { pending } = engine;
  stop(pending);
  if (!text.trim()) return;
  const local = resolveLocal(o.config, engine.corrections, text);
  if (local) o.dispatch({ type: "decided", text, decision: local });
  if (local?.source === "user") return;
  const cached = engine.cache.get(keyOf(o, text));
  if (!cached) {
    later(engine, o, text);
    return;
  }
  pending.frame = requestAnimationFrame(() => {
    pending.frame = null;
    o.dispatch({ type: "decided", text, decision: cached });
  });
}

function now(engine: Engine, o: DecideOptions, text: string): Promise<Decision | null> {
  const known = resolveLocal(o.config, engine.corrections, text) ?? engine.cache.get(keyOf(o, text));
  return known ? Promise.resolve(known) : ask(o, text, new AbortController().signal);
}

function load(engine: Engine, store: CorrectionStore, onError: OnError | undefined): void {
  const read = store.list();
  engine.read = read;
  read.then(
    (list) => {
      if (engine.read === read) engine.corrections = list;
    },
    (error: unknown) => {
      if (engine.read === read) onError?.("corrections", error);
    },
  );
}

export function useDecide(o: DecideOptions): Decider {
  const box = useRef<Engine | null>(null);
  const latest = useLatest(o);
  const engine = () => (box.current ??= createEngine());
  const { store, who: { org, user } } = o;
  useLayoutEffect(() => {
    const current = engine();
    const refresh = () => { load(current, store, latest.current.onError); };
    refresh();
    const unsubscribe = store.subscribe?.(refresh);
    return () => {
      unsubscribe?.();
      current.read = null;
      current.corrections = [];
    };
  }, [store, org, user, latest]);
  useLayoutEffect(() => {
    const { pending } = engine();
    return () => { stop(pending); };
  }, [org, user]);
  return {
    type(text) {
      type(engine(), latest.current, text);
    },
    now: (text) => now(engine(), latest.current, text),
    cancel() {
      stop(engine().pending);
    },
    forget(text) {
      stop(engine().pending);
      engine().cache.delete(keyOf(latest.current, text));
    },
    reload() {
      const current = engine();
      if (current.read) load(current, latest.current.store, latest.current.onError);
    },
  };
}
