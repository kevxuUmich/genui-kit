import { gzipSync } from "node:zlib";

export function totalGzip(chunks) {
  if (chunks.length === 0 || chunks.some((chunk) => !chunk.length)) throw new Error("Build all assets before measuring them.");
  return chunks.reduce((sum, chunk) => sum + gzipSync(chunk).length, 0);
}

export function distribution(samples) {
  if (samples.length === 0 || samples.some((n) => !Number.isFinite(n) || n < 0)) throw new Error("Invalid timing samples.");
  const ordered = samples.toSorted((a, b) => a - b);
  const at = (q) => ordered[Math.ceil(q * ordered.length) - 1];
  return { median: at(0.5), p95: at(0.95) };
}

export function assess(measurements) {
  if (!measurements.length) throw new Error("No measurements to check.");
  return measurements.flatMap(({ name, actual, limit, unit }) => {
    if (![actual, limit].every((number) => Number.isFinite(number) && number > 0)) {
      throw new Error(`Missing or invalid measurement or budget for ${name}.`);
    }
    return actual > limit ? [`${name} measured ${actual} ${unit}, above the limit of ${limit} ${unit}.`] : [];
  });
}
