import { expect, test } from "vitest";
import { linesOf, squaresOf, type DiffLine } from "./diff";
import { inviteLimit } from "./fixture";
import { paint, slice } from "./highlight";

const patchOf = (index: number) => inviteLimit.files[index]?.patch ?? "";
const numbers = (lines: DiffLine[]) => lines.map((line) => ("code" in line ? [line.before, line.after] : line.kind));
const marked = (lines: DiffLine[]) => lines.flatMap((line) => ("code" in line && line.changed ? [line.code.slice(...line.changed)] : []));

test("each line keeps its number on the side it belongs to", () => {
  expect(numbers(linesOf(patchOf(0)))).toEqual([
    "hunk", [1, 1], [null, 2], [2, 3], [3, 4], [4, 5], [null, 6], [null, 7], [null, 8], [null, 9], [5, 10], [6, null], [null, 11], [7, 12],
  ]);
});

test("a second hunk starts from its own numbers, with or without counts", () => {
  expect(numbers(linesOf("@@ -1 +1 @@\n-a\n+b\n@@ -40,2 +40,2 @@ function late() {\n same\n-c\n+d\n"))).toEqual([
    "hunk", [1, null], [null, 1], "hunk", [40, 40], [41, null], [null, 41],
  ]);
});

test("a missing newline is a note that takes no number, and an empty context line does", () => {
  const lines = linesOf("@@ -1,3 +1,3 @@\r\n a\r\n\r\n-b\r\n\\ No newline at end of file\r\n+c\r\n\\ No newline at end of file");
  expect(numbers(lines)).toEqual(["hunk", [1, 1], [2, 2], [3, null], "note", [null, 3], "note"]);
  expect(lines[4]).toEqual({ kind: "note", text: "No newline at end of file" });
  expect(lines[1]).toMatchObject({ code: "a" });
});

test("a changed line marks the words that changed, and a rewritten one marks nothing", () => {
  expect(marked(linesOf(patchOf(0)))).toEqual([", left: allowed.left"]);
  expect(marked(linesOf("@@ -1,2 +1,2 @@\n-const a = 1;\n-const b = 2;\n+const a = 3;\n+const b = 4;"))).toEqual(["1", "2", "3", "4"]);
  expect(marked(linesOf("@@ -1,2 +1 @@\n-const a = 1;\n-const b = 2;\n+const a = 3;"))).toEqual([]);
  expect(marked(linesOf("@@ -1 +1 @@\n-return early;\n+const total = sum(rows);"))).toEqual([]);
  expect(marked(linesOf("@@ -1 +1 @@\n-say('ok 👍');\n+say('ok 👎');"))).toEqual(["👍", "👎"]);
});

test("five squares share out what was added and removed", () => {
  expect(squaresOf(6, 1)).toEqual(["added", "added", "added", "added", "removed"]);
  expect(squaresOf(2, 0)).toEqual(["added", "added", "none", "none", "none"]);
  expect(squaresOf(0, 40)).toEqual(["removed", "removed", "removed", "removed", "removed"]);
  expect(squaresOf(0, 0)).toEqual(["none", "none", "none", "none", "none"]);
});

const joined = (code: string, file = "a.ts") => paint(code, file).map(({ text }) => text).join("");
const kinds = (code: string, file = "a.ts") => paint(code, file).filter(({ kind }) => kind !== "plain").map(({ kind, text }) => [kind, text]);

test("coloring never changes the code", () => {
  const lines = inviteLimit.files.flatMap(({ patch }) => linesOf(patch ?? "")).flatMap((line) => ("code" in line ? [line.code] : []));
  for (const code of [...lines, "", '"open string', "a // b", "x = `${y}`; // done"]) expect(joined(code)).toBe(code);
});

test("words are colored by what they are, and only in files it knows", () => {
  expect(kinds('const used = add("return 20", HOURLY, 20);')).toEqual([["keyword", "const"], ["call", "add"], ["string", '"return 20"'], ["constant", "HOURLY"], ["constant", "20"]]);
  expect(kinds('fetch("https://a.example"); // return')).toEqual([["call", "fetch"], ["string", '"https://a.example"'], ["comment", "// return"]]);
  expect(kinds("return early", "notes.yml")).toEqual([]);
  expect(paint("return early", "notes.yml")).toEqual([{ kind: "plain", text: "return early" }]);
});

test("a cut through colored code keeps each piece's color", () => {
  const spans = paint('const a = "one two";', "a.tsx");
  expect(slice(spans, 0, 14)).toEqual([{ kind: "keyword", text: "const" }, { kind: "plain", text: " a = " }, { kind: "string", text: '"one' }]);
  expect(slice(spans, 14, 20).map(({ text }) => text).join("")).toBe(' two";');
});
