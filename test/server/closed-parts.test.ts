import { expect, test } from "vitest";
import { closedParts } from "../../src/server/closed-parts";
import { sampleView } from "../fixtures/view";

const { title, parts, lead } = sampleView;
const written = { title, parts, lead };

const inPieces = (json: string, size: number) => {
  const read = closedParts();
  const found = [];
  for (let at = 0; at < json.length; at += size) found.push(...read(json.slice(at, at + size)));
  return found;
};

test.each([1, 2, 7, 64, 10_000])("the title comes first, each part comes once it closes and the headline comes last, read %i characters at a time", (size) => {
  const expected = [{ title }, ...parts.map((part) => ({ part })), { lead }];
  expect(inPieces(JSON.stringify(written), size)).toEqual(expected);
  expect(inPieces(JSON.stringify(written, null, 2), size)).toEqual(expected);
});

test("brackets, quotes and slashes inside a text are only text", () => {
  const part = { kind: "text", title: 'A "quoted" }]{ title', body: "back\\slash \\\" ]} and { [" };
  expect(inPieces(JSON.stringify({ title: 'Set {1, 2} "now"', parts: [part, part] }), 1)).toEqual([{ title: 'Set {1, 2} "now"' }, { part }, { part }]);
});

test("a part that never closes is not returned", () => {
  const json = JSON.stringify(written);
  expect(inPieces(json.slice(0, json.lastIndexOf("Mosquito")), 5)).toEqual([{ title: sampleView.title }, { part: sampleView.parts[0] }]);
});

test("a headline with quotes and brackets is only text", () => {
  expect(inPieces(JSON.stringify({ title: "T", parts: [], lead: 'So-called "flu" ]} leads' }), 1)).toEqual([{ title: "T" }, { lead: 'So-called "flu" ]} leads' }]);
});

test("a view with no parts gives only its title", () => {
  expect(inPieces('{"title":"","parts":[]}', 3)).toEqual([{ title: "" }]);
});
