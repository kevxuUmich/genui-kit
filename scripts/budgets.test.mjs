import { describe, expect, test } from "vitest";
import { assess, distribution, totalGzip } from "./limits.mjs";
import { gzipSync } from "node:zlib";

describe("performance gates", () => {
  test("measure each transfer independently, including lazy chunks", () => {
    const chunks = ["first".repeat(500), "first".repeat(500)];
    expect(totalGzip(chunks)).toBe(2 * gzipSync(chunks[0]).length);
    expect(() => totalGzip([])).toThrow(/assets/u);
  });

  test("uses nearest-rank percentiles without changing the raw samples", () => {
    const samples = Array.from({ length: 100 }, (_, index) => 100 - index);
    expect(distribution(samples)).toEqual({ median: 50, p95: 95 });
    expect(samples[0]).toBe(100);
    expect(() => distribution([])).toThrow(/samples/u);
    expect(() => distribution([5, NaN])).toThrow(/samples/u);
  });

  test("allows the limit itself and reports every regression with its units", () => {
    const check = (name, actual, unit) => ({ name, actual, unit, limit: 10 });
    expect(assess([check("core", 10, "bytes")])).toEqual([]);
    const errors = assess([check("core", 11, "bytes"), check("typing", 10.01, "ms")]);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(/core.*11.*10.*bytes/u);
    expect(errors[1]).toMatch(/typing.*10\.01.*10.*ms/u);
  });

  test("a missing, non-finite or empty result cannot pass", () => {
    expect(() => assess([])).toThrow(/measurements/u);
    for (const actual of [undefined, Infinity, NaN, 0, -1]) {
      expect(() => assess([{ name: "client", actual, unit: "bytes", limit: 20 }])).toThrow(/client/u);
    }
    expect(() => assess([{ name: "new export", actual: 1, unit: "bytes" }])).toThrow(/new export/u);
  });
});
