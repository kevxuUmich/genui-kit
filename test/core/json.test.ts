import { expect, test } from "vitest";
import { canonicalJson } from "../../src/core/json";

test("canonical JSON sorts keys at every depth and keeps array order", () => {
  expect(canonicalJson({ b: 1, a: { d: [{ f: 1, e: 2 }, 3], c: null } })).toBe('{"a":{"c":null,"d":[{"e":2,"f":1},3]},"b":1}');
});

test("canonical JSON of a scalar is its JSON", () => {
  expect(canonicalJson("x")).toBe('"x"');
});
