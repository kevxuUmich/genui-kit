import type { FillLine } from "genui-kit";
import { TransportError, type Transport, type TransportOptions } from "genui-kit/react";

export const LIVE_WAIT_MS = 4000;

type Path = "live" | "local";
type FillRequest = Parameters<Transport["fill"]>[0];
type Options = { wait?: (ms: number) => AbortSignal };
export type DemoTransport = Transport & { pathOf(messageId: string): Path; subscribe(listener: () => void): () => void };

const LAPSED = Symbol("lapsed");

async function within<T>(answer: Promise<T>, wait: AbortSignal): Promise<T | typeof LAPSED> {
  const done = new AbortController();
  const lapsed = new Promise<typeof LAPSED>((resolve) => {
    const lapse = () => {
      resolve(LAPSED);
    };
    if (wait.aborted) lapse();
    wait.addEventListener("abort", lapse, { once: true, signal: done.signal });
  });
  try {
    return await Promise.race([answer, lapsed]);
  } finally {
    done.abort();
  }
}

async function* resumed(first: IteratorResult<FillLine>, lines: AsyncIterator<FillLine>): AsyncGenerator<FillLine> {
  if (first.done === true) return;
  yield first.value;
  yield* { [Symbol.asyncIterator]: () => lines };
}

export function demoTransport(live: Transport, local: Transport, { wait = (ms) => AbortSignal.timeout(ms) }: Options = {}): DemoTransport {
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
        const answer = await within(ask(live, { ...o, signal: AbortSignal.any([o.signal, cut.signal]) }), wait(LIVE_WAIT_MS));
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
      const first = await within(lines.next(), wait(LIVE_WAIT_MS));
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
    decide: (text, o) => attempt(o, (from, p) => from.decide(text, p)),
    async *fill(request, o) {
      const begun = pathOf(o.messageId) === "live" ? await begin(request, o) : null;
      yield* begun ?? local.fill(request, o);
    },
    context: (request, o) => attempt(o, (from, p) => from.context(request, p)),
    run: (request, o) => attempt(o, (from, p) => from.run(request, p)),
    observe: (event, o) => attempt(o, (from, p) => from.observe(event, p)),
    pathOf,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
