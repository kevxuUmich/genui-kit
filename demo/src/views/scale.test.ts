import { expect, test } from "vitest";
import { labelsFor, scaleOf } from "./scale";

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

test.each([
  [5, 6, [0, 1, 2, 3, 4]],
  [8, 6, [0, 2, 4, 7]],
  [8, 3, [0, 4, 7]],
  [50, 6, [0, 10, 20, 30, 40, 49]],
  [2, 1, [0, 1]],
])("%i points with room for %i labels are labeled at %j", (count, fits, labeled) => {
  expect(labelsFor(count, fits)).toEqual(labeled);
});

test("labels always hold both ends, never outgrow their room and never crowd the last one", () => {
  for (let count = 2; count <= 50; count += 1) {
    for (let fits = 2; fits <= 12; fits += 1) {
      const labeled = labelsFor(count, fits);
      const gaps = labeled.slice(1).map((at, index) => at - (labeled[index] ?? 0));
      expect([labeled[0], labeled.at(-1)]).toEqual([0, count - 1]);
      expect(labeled.length).toBeLessThanOrEqual(fits);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual((gaps[0] ?? 0) * 0.75);
    }
  }
});
