import { expect, test } from "vitest";
import { scaleOf } from "./scale";

test.each([
  [[1.4, 4.7], [0, 2, 4, 6]],
  [[0, 0], [0, 0.25, 0.5, 0.75, 1]],
  [[-7, 2], [-7.5, -5, -2.5, 0, 2.5]],
  [[-40, -10], [-40, -30, -20, -10, 0]],
  [[0.1, 0.3], [0, 0.1, 0.2, 0.3]],
  [[1_900_000_000], [0, 500_000_000, 1_000_000_000, 1_500_000_000, 2_000_000_000]],
])("%j gets clean ticks that cover it and zero", (values, ticks) => {
  const scale = scaleOf(values);
  expect(scale.ticks).toEqual(ticks);
  expect(scale.low).toBeLessThanOrEqual(Math.min(0, ...values));
  expect(scale.high).toBeGreaterThanOrEqual(Math.max(0, ...values));
});
