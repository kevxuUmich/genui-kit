import { LRU, type FillLine } from "@kevinxu-cmd/genui-kit";
import { TransportError, type AllowanceTransport, type Transport, type TransportOptions } from "@kevinxu-cmd/genui-kit/react";
import { spotCalculation } from "../cards/calculator/logic";

export const LIVE_WAIT_MS = 4000;

type Path = "live" | "local";
type FillRequest = Parameters<Transport["fill"]>[0];
type Options = { wait?: (ms: number) => AbortSignal };
type Undoing = Pick<AllowanceTransport, "undo">;
export type DemoTransport = Transport & Undoing & { pathOf(messageId: string): Path; subscribe(listener: () => void): () => void };

const LAPSED = Symbol("lapsed");

async function within<T>(answer: Promise<T>, timeout: AbortSignal, signal: AbortSignal): Promise<T | typeof LAPSED> {
  const done = new AbortController();
  const wait = AbortSignal.any([timeout, signal]);
  const lapsed = new Promise<typeof LAPSED>((resolve) => {
    const lapse = () => {
      resolve(LAPSED);
    };
    if (wait.aborted) lapse();
    wait.addEventListener("abort", lapse, { once: true, signal: done.signal });
  });
  try {
    const result = await Promise.race([answer, lapsed]);
    signal.throwIfAborted();
    return result;
  } finally {
    done.abort();
  }
}

async function* resumed(first: IteratorResult<FillLine>, lines: AsyncIterator<FillLine>): AsyncGenerator<FillLine> {
  if (first.done === true) return;
  yield first.value;
  yield* { [Symbol.asyncIterator]: () => lines };
}

function routeRuns(live: Transport, local: Transport, pathOf: (id: string) => Path, wait: NonNullable<Options["wait"]>): Transport["run"] {
  const routes = new LRU<string, Path>(1000);
  return async (request, options) => {
    const prior = routes.get(request.key);
    const path = prior ?? pathOf(options.messageId);
    routes.set(request.key, path);
    if (path === "local") return local.run(request, options);
    const cut = new AbortController();
    const signal = AbortSignal.any([options.signal, cut.signal]);
    try {
      const answer = await within(live.run(request, { ...options, signal }), wait(LIVE_WAIT_MS), options.signal);
      if (answer !== LAPSED) return answer;
      cut.abort();
      throw new TransportError(408, "timeout");
    } catch (error) {
      if (prior || options.signal.aborted || !(error instanceof TransportError) || error.status !== 429 || error.code !== "cap") throw error;
      routes.set(request.key, "local");
      return local.run(request, options);
    }
  };
}

export function demoTransport(live: Transport, local: Transport & Undoing, { wait = (ms) => AbortSignal.timeout(ms) }: Options = {}): DemoTransport {
  let capped = false;
  const gone = new Set<string>();
  const listeners = new Set<() => void>();
  const pathOf = (messageId: string): Path => (capped || gone.has(messageId) ? "local" : "live");

  function leave(messageId: string, error: unknown): void {
    if (error instanceof TransportError && error.code === "cap") capped = true;
    else gone.add(messageId);
    for (const listener of listeners) listener();
  }

  async function attempt<T>(o: TransportOptions, ask: (from: Transport, o: TransportOptions) => Promise<T>): Promise<T> {
    if (pathOf(o.messageId) === "live") {
      const cut = new AbortController();
      try {
        const answer = await within(ask(live, { ...o, signal: AbortSignal.any([o.signal, cut.signal]) }), wait(LIVE_WAIT_MS), o.signal);
        if (answer !== LAPSED) return answer;
        cut.abort();
        leave(o.messageId, null);
      } catch (error) {
        if (o.signal.aborted) throw error;
        leave(o.messageId, error);
      }
    }
    return ask(local, o);
  }

  async function begin(request: FillRequest, o: TransportOptions): Promise<AsyncIterable<FillLine> | null> {
    const cut = new AbortController();
    const lines = live.fill(request, { ...o, signal: AbortSignal.any([o.signal, cut.signal]) })[Symbol.asyncIterator]();
    try {
      const first = await within(lines.next(), wait(LIVE_WAIT_MS), o.signal);
      if (first !== LAPSED) return resumed(first, lines);
      cut.abort();
      leave(o.messageId, null);
    } catch (error) {
      if (o.signal.aborted) throw error;
      leave(o.messageId, error);
    }
    return null;
  }

  return {
    decide(text, o) {
      const calculation = spotCalculation(text);
      return calculation ? Promise.resolve(calculation) : attempt(o, (from, p) => from.decide(text, p));
    },
    async *fill(request, o) {
      const begun = request.action !== "calculate" && pathOf(o.messageId) === "live" ? await begin(request, o) : null;
      yield* begun ?? local.fill(request, o);
    },
    context: (request, o) => attempt(o, (from, p) => from.context(request, p)),
    run: routeRuns(live, local, pathOf, wait),
    observe: (event, o) => attempt(o, (from, p) => from.observe(event, p)),
    undo: (request, o) => local.undo(request, o),
    pathOf,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
