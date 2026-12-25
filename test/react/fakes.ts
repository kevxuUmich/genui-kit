import { act, renderHook } from "@testing-library/react";
import { vi } from "vitest";
import type { Allowance, AllowanceStatus, Candidate, ContextAnswer, CorrectionStore, Decision, Effects, FillLine, GenuiConfig, JsonObject, JsonValue, RunAnswer, UndoAnswer } from "../../src/core";
import { useComposer, type AllowanceTransport, type Transport } from "../../src/react";
import { config } from "../fixtures/config";
import { deferred, type Deferred } from "../schedule";

type Options = Parameters<typeof useComposer>[0];

export function lineStream<T = FillLine>() {
  const queue: T[] = [];
  const state: { done: boolean; failure: Error | null; wake: () => void } = { done: false, failure: null, wake: () => undefined };
  return {
    push(...lines: T[]) {
      queue.push(...lines);
      state.wake();
    },
    close() {
      state.done = true;
      state.wake();
    },
    fail(error: Error) {
      state.failure = error;
      state.wake();
    },
    async *iterate(signal: AbortSignal): AsyncGenerator<T> {
      for (;;) {
        const next = queue.shift();
        if (next) {
          yield next;
          continue;
        }
        if (state.failure) throw state.failure;
        if (state.done) return;
        signal.throwIfAborted();
        await new Promise<void>((resolve) => {
          state.wake = resolve;
          signal.addEventListener("abort", () => { resolve(); }, { once: true });
        });
      }
    },
  };
}

function nth<T>(list: T[], index: number, what: string): T {
  const item = list[index];
  if (item === undefined) throw new Error(`no ${what} number ${String(index)} was asked for`);
  return item;
}

export function fakeTransport() {
  const decides: Deferred<Decision>[] = [];
  const fills: ReturnType<typeof lineStream>[] = [];
  const contexts: Deferred<ContextAnswer>[] = [];
  const runs: Deferred<RunAnswer>[] = [];
  const queue = <T>(list: Deferred<T>[]) => () => {
    const next = deferred<T>();
    list.push(next);
    return next.promise;
  };
  const transport = {
    decide: vi.fn<Transport["decide"]>(queue(decides)),
    fill: vi.fn<Transport["fill"]>((_request, options) => {
      const stream = lineStream();
      fills.push(stream);
      return stream.iterate(options.signal);
    }),
    context: vi.fn<Transport["context"]>(queue(contexts)),
    run: vi.fn<Transport["run"]>(queue(runs)),
    observe: vi.fn<Transport["observe"]>(() => Promise.resolve()),
  };
  return {
    transport,
    decide: (index: number) => nth(decides, index, "decision"),
    fill: (index: number) => nth(fills, index, "fill"),
    context: (index: number) => nth(contexts, index, "context"),
    run: (index: number) => nth(runs, index, "run"),
  };
}

export function fakeStore(list: { text: string; action: string; savedAt: number }[] = []) {
  return {
    list: vi.fn<CorrectionStore["list"]>(() => Promise.resolve(list)),
    save: vi.fn<CorrectionStore["save"]>(() => Promise.resolve()),
    remove: vi.fn<CorrectionStore["remove"]>(() => Promise.resolve()),
  };
}

export function fakeAllowances() {
  const lists: Deferred<AllowanceStatus[]>[] = [];
  const grants: Deferred<Allowance>[] = [];
  const revokes: Deferred<undefined>[] = [];
  const undos: Deferred<UndoAnswer>[] = [];
  const queue = <T>(list: Deferred<T>[]) => () => {
    const next = deferred<T>();
    list.push(next);
    return next.promise;
  };
  return {
    transport: {
      allowances: vi.fn<AllowanceTransport["allowances"]>(queue(lists)),
      grant: vi.fn<AllowanceTransport["grant"]>(queue(grants)),
      revoke: vi.fn<AllowanceTransport["revoke"]>(queue(revokes)),
      undo: vi.fn<AllowanceTransport["undo"]>(queue(undos)),
    },
    list: (index: number) => nth(lists, index, "list"),
    grant: (index: number) => nth(grants, index, "grant"),
    revoke: (index: number) => nth(revokes, index, "revoke"),
    undo: (index: number) => nth(undos, index, "undo"),
  };
}

export function renderComposer(transport: Options["transport"], overrides: Partial<Options> = {}) {
  const onSend = vi.fn<Options["onSend"]>();
  const hook = renderHook(() =>
    useComposer({ config, transport, who: { org: "o1", user: "u1" }, timeZone: "America/New_York", onSend, ...overrides }),
  );
  return { ...hook, onSend };
}

export async function flush(work: () => void = () => undefined) {
  await act(async () => {
    work();
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  });
}

export const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
export const nextFrame = () => act(() => vi.advanceTimersToNextFrame());
export const settle = <T>(pending: Deferred<T>, value: T) => flush(() => { pending.resolve(value); });
export const fail = <T>(pending: Deferred<T>, error: unknown) => flush(() => { pending.reject(error); });

export function key(name: string, mods: Partial<{ metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; isComposing: boolean }> = {}) {
  return { key: name, metaKey: false, ctrlKey: false, shiftKey: false, isComposing: false, preventDefault: vi.fn(), ...mods };
}

const labels = [...Object.keys(config.actions), "none"];
export function sure(action: string, p = 0.9): Decision {
  const others = labels.filter((label) => label !== action);
  const probabilities = Object.fromEntries([[action, p] as const, ...others.map((label) => [label, (1 - p) / others.length] as const)]);
  return { action, probabilities, source: "model", model: "jev-1" };
}

export function withContext(contextQuery: (fields: JsonObject) => JsonValue | null): GenuiConfig {
  return { ...config, actions: { ...config.actions, send_email: { ...config.actions.send_email, contextQuery } } };
}

const reachedBy = (field: string) => (fields: JsonObject): Effects => {
  const people = Array.isArray(fields[field]) ? (fields[field] as Candidate[]) : [];
  return { reaches: people.map(({ id, label }) => ({ id, label })) };
};
export const described: GenuiConfig = {
  ...config,
  actions: {
    ...config.actions,
    create_event: { ...config.actions.create_event, effects: reachedBy("guests"), undo: "binding" },
    send_email: { ...config.actions.send_email, effects: reachedBy("to") },
  },
};
export const HOLD = "hold friday 2 to 3 for focus";
export const held: FillLine[] = [
  { step: "parse", fields: { start: "2026-12-25T14:00", end: "2026-12-25T15:00" }, ms: 3 },
  { step: "texts", fields: { title: "Focus time" }, ms: 700 },
];
export const TEXT = "email dana the q3 deck";
export const dana: Candidate = { id: "c-dana", label: "Dana Lee", detail: "dana@company.example", value: "dana@company.example" };
export const filled: FillLine[] = [
  { step: "lookup", field: "to", query: "dana", value: dana, ms: 40 },
  { step: "texts", fields: { subject: "Q3 deck", body: "Here it is." }, ms: 900 },
];
export const end: FillLine = { step: "end", complete: true, missing: [], picks: [] };
