/* Copyright (c) 2026 Shapeshift contributors. MIT License. */
export class LRU<K, V> {
  #map = new Map<K, V>();
  constructor(private readonly max: number) {}

  get(key: K): V | undefined {
    const v = this.#map.get(key);
    if (v === undefined) return undefined;
    this.#map.delete(key);
    this.#map.set(key, v);
    return v;
  }

  set(key: K, value: V) {
    this.#map.delete(key);
    this.#map.set(key, value);
    if (this.#map.size > this.max) this.#map.delete(this.#map.keys().next().value as K);
  }

  delete(key: K) {
    this.#map.delete(key);
  }

  get size() {
    return this.#map.size;
  }
}
