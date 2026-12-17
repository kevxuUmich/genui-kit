import { expect, test } from "vitest";
import { canonicalJson, isJsonObject } from "../../src/core/json";

test("canonical JSON sorts keys at every depth and keeps array order", () => {
  expect(canonicalJson({ b: 1, a: { d: [{ f: 1, e: 2 }, 3], c: null } })).toBe('{"a":{"c":null,"d":[{"e":2,"f":1},3]},"b":1}');
});

test("canonical JSON of a scalar is its JSON", () => {
  expect(canonicalJson("x")).toBe('"x"');
});

test("a submission fingerprint preserves nested lists, escaping, scalar types and unusual field names", () => {
  const value = { "z\"": [null, true, false, "1", 1, "\n", { "": [] }], constructor: {}, a: { z: 0, a: -2 } };
  const sorted = { a: { a: -2, z: 0 }, constructor: {}, 'z"': value['z"'] };
  expect(canonicalJson(value)).toBe(JSON.stringify(sorted));
  expect(canonicalJson(sorted)).toBe(JSON.stringify(sorted));
  expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
  expect(canonicalJson(["a,b", "c"])).not.toBe(canonicalJson(["a", "b,c"]));
});

test("a JSON object excludes every scalar, undefined, and lists", () => {
  for (const value of [null, undefined, "text", 0, false, [], [{}]]) expect(isJsonObject(value)).toBe(false);
  expect(isJsonObject({})).toBe(true);
});
