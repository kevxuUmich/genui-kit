import { useEffect, useRef } from "react";
import { LRU, normalise, resolveLocal, type ComposerEvent, type Correction, type CorrectionStore, type Decision, type GenuiConfig } from "../core";
import type { OnError, Transport } from "./transport";
import { useLatest } from "./use-latest";

const DECIDE_MS = 120;
const CACHED = 300;

type Pending = { timer: ReturnType<typeof setTimeout> | null; frame: number | null; controller: AbortController | null };
type Engine = { cache: LRU<string, Decision>; corrections: Correction[]; pending: Pending };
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

const createEngine = (): Engine => ({ cache: new LRU(CACHED), corrections: [], pending: { timer: null, frame: null, controller: null } });
const keyOf = (o: DecideOptions, text: string) => JSON.stringify([o.who.org, o.who.user, normalise(text)]);

function stop(pending: Pending): void {
  if (pending.timer !== null) clearTimeout(pending.timer);
  if (pending.frame !== null) cancelAnimationFrame(pending.frame);
  pending.controller?.abort();
  Object.assign(pending, { timer: null, frame: null, controller: null });
}

async function ask(engine: Engine, o: DecideOptions, text: string, signal: AbortSignal): Promise<Decision | null> {
  try {
    const decision = await o.transport.decide(text, { signal, messageId: o.messageId, timeZone: o.timeZone });
    if (decision.source === "model") engine.cache.set(keyOf(o, text), decision);
    return signal.aborted ? null : decision;
  } catch (error) {
    if (!signal.aborted) o.onError?.("decide", error);
    return null;
  }
}

function later(engine: Engine, o: DecideOptions, text: string): void {
  const { pending } = engine;
  pending.timer = setTimeout(() => {
    const controller = new AbortController();
    Object.assign(pending, { timer: null, controller });
    void ask(engine, o, text, controller.signal).then((decision) => {
      if (decision) o.dispatch({ type: "decided", text, decision });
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
  return known ? Promise.resolve(known) : ask(engine, o, text, new AbortController().signal);
}

function load(engine: Engine, store: CorrectionStore, onError: OnError | undefined, live: () => boolean = () => true): void {
  store.list().then(
    (list) => {
      if (live()) engine.corrections = list;
    },
    (error: unknown) => {
      onError?.("corrections", error);
    },
  );
}

export function useDecide(o: DecideOptions): Decider {
  const box = useRef<Engine | null>(null);
  const latest = useLatest(o);
  const engine = () => (box.current ??= createEngine());
  const { store } = o;
  useEffect(() => {
    let live = true;
    load(engine(), store, latest.current.onError, () => live);
    return () => {
      live = false;
    };
  }, [store, latest]);
  useEffect(() => store.subscribe?.(() => { load(engine(), store, latest.current.onError); }), [store, latest]);
  useEffect(
    () => () => {
      stop(engine().pending);
    },
    [],
  );
  return {
    type(text) {
      type(engine(), latest.current, text);
    },
    now: (text) => now(engine(), latest.current, text),
    cancel() {
      stop(engine().pending);
    },
    forget(text) {
      engine().cache.delete(keyOf(latest.current, text));
    },
    reload() {
      load(engine(), latest.current.store, latest.current.onError);
    },
  };
}
