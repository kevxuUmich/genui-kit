import { expect, test } from "vitest";
import { closedParts } from "../../src/server/closed-parts";
import { sampleView } from "../fixtures/view";

const inPieces = (json: string, size: number) => {
  const read = closedParts();
  const found = [];
  for (let at = 0; at < json.length; at += size) found.push(...read(json.slice(at, at + size)));
  return found;
};

test.each([1, 2, 7, 64, 10_000])("the title comes first and each part comes once it closes, read %i characters at a time", (size) => {
  const expected = [{ title: sampleView.title }, ...sampleView.parts.map((part) => ({ part }))];
  expect(inPieces(JSON.stringify(sampleView), size)).toEqual(expected);
  expect(inPieces(JSON.stringify(sampleView, null, 2), size)).toEqual(expected);
});

test("brackets, quotes and slashes inside a text are only text", () => {
  const part = { kind: "text", title: 'A "quoted" }]{ title', body: "back\\slash \\\" ]} and { [" };
  expect(inPieces(JSON.stringify({ title: 'Set {1, 2} "now"', parts: [part, part] }), 1)).toEqual([{ title: 'Set {1, 2} "now"' }, { part }, { part }]);
});

test("a part that never closes is not returned", () => {
  const json = JSON.stringify(sampleView);
  expect(inPieces(json.slice(0, json.lastIndexOf("Mosquito")), 5)).toEqual([{ title: sampleView.title }, { part: sampleView.parts[0] }]);
});

test("a view with no parts gives only its title", () => {
  expect(inPieces('{"title":"","parts":[]}', 3)).toEqual([{ title: "" }]);
});
