import { canonicalJson, LRU, type JsonValue } from "../core";

export function createMemo<V>(size: number): (key: JsonValue[], make: () => Promise<V>) => Promise<V> {
  const cache = new LRU<string, V>(size);
  return async (key, make) => {
    const id = canonicalJson(key);
    const hit = cache.get(id);
    if (hit !== undefined) return hit;
    const value = await make();
    if (value !== null && value !== undefined) cache.set(id, value);
    return value;
  };
}
