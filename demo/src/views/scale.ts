const STEPS = [1, 2, 2.5, 5, 10];
const GAPS = 4;

export function scaleOf(values: number[]): { ticks: number[]; low: number; high: number } {
  const from = Math.min(0, ...values);
  const span = Math.max(0, ...values) - from || 1;
  const power = 10 ** Math.floor(Math.log10(span / GAPS));
  const step = (STEPS.find((size) => size * power * GAPS >= span) ?? 10) * power;
  const first = Math.floor(from / step);
  const count = Math.ceil((from + span) / step) - first;
  const ticks = Array.from({ length: count + 1 }, (_, index) => Number(((first + index) * step).toPrecision(12)));
  return { ticks, low: first * step, high: (first + count) * step };
}
