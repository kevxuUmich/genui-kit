import { canonicalJson, LRU, type JsonValue } from "../core";

export const ANSWER_MS = 30_000;
export const WRITER_MS = 600_000;

export const clockOf = (bindings: { now?: () => Date }) => () => (bindings.now?.() ?? new Date()).getTime();

export function createMemo<V>(size: number, keepMs: number, now: () => number): (key: JsonValue[], make: () => Promise<V>) => Promise<V> {
  const cache = new LRU<string, { value: V; at: number }>(size);
  return async (key, make) => {
    const id = canonicalJson(key);
    const hit = cache.get(id);
    if (hit && now() - hit.at < keepMs) return hit.value;
    const value = await make();
    if (value !== null && value !== undefined) cache.set(id, { value, at: now() });
    return value;
  };
}
