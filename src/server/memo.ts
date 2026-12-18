import { canonicalJson, LRU, type JsonValue } from "../core";

export const ANSWER_MS = 30_000;
export const WRITER_MS = 600_000;

export const clockOf = (bindings: { now?: () => Date }) => () => (bindings.now?.() ?? new Date()).getTime();

export type Memo<V> = (key: JsonValue[], signal: AbortSignal, make: () => Promise<V>) => Promise<V>;

export function createMemo<V>(size: number, keepMs = Infinity, now: () => number = Date.now): Memo<V> {
  const cache = new LRU<string, { value: V; at: number; order: number }>(size);
  let issued = 0;
  return async (key, signal, make) => {
    signal.throwIfAborted();
    const id = canonicalJson(key);
    const hit = cache.get(id);
    if (hit && now() - hit.at < keepMs) return hit.value;
    const order = ++issued;
    const value = await make();
    if (signal.aborted || value === null || value === undefined) return value;
    if ((cache.get(id)?.order ?? 0) < order) cache.set(id, { value, at: now(), order });
    return value;
  };
}
