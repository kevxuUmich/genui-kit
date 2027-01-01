import { expect, test } from "vitest";
import { drawnSpec, strangeWords, type JsonObject } from "../../src/core";
import { choicesOf, propertiesOf, readable } from "../../src/core/drawing";

const schema = (properties: JsonObject, more: JsonObject = {}): JsonObject => ({ type: "object", properties, ...more });
const spec = (properties: JsonObject, fields: JsonObject = {}, facts: JsonObject = {}) => drawnSpec({ name: "book_room", description: "Books a room.", app: "Acme Rooms", schema: schema(properties) }, { fields, facts }).fields;

test.each([
  [{ type: "string" }, "text"],
  [{ type: "integer" }, "number"],
  [{ type: ["number", "null"] }, "number"],
  [{ type: "string", format: "date" }, "date"],
  [{ type: "string", format: "time" }, "time"],
  [{ type: "string", format: "date-time" }, "text"],
  [{ type: "boolean" }, "choice"],
  [{ type: "string", enum: ["a", "b"] }, "choice"],
  [{ anyOf: [{ type: "string" }, { type: "null" }] }, "text"],
  [{ type: "array", items: { type: "string" } }, "list"],
  [{ type: "object" }, "list"],
  [{ type: "string", contentMediaType: "image/png" }, "text"],
  [{}, "fact"],
] as [JsonObject, string][])("an argument described as %j is drawn as a %s", (property, kind) => {
  expect(spec({ it: property }).it).toMatchObject({ kind, stays: true });
});

test("every argument stays in view, even one the tool never described", () => {
  expect(spec({ note: { type: "string" } }, { note: "Hi", surprise: "yes", nested: { a: 1 } })).toMatchObject({ note: { stays: true }, surprise: { kind: "fact", stays: true }, nested: { kind: "list", stays: true } });
});

test("an argument that does not match its type is shown as what it is", () => {
  expect(spec({ note: { type: "string" } }, { note: ["one", "two"] }).note).toMatchObject({ kind: "list" });
});

test("a background fact may go in a tab, but a price or a list of names may not", () => {
  const facts = { listing: "Loft", total: 554, fare: "$18.40", owed: "18 €", people: ["Nora Lee"], files: [{ path: "a.ts", lines: [{ kind: "add", text: "x" }] }], cover: "https://a.example/x.png" };
  const fields = spec({}, {}, facts);
  expect(Object.entries(fields).filter(([, { stays }]) => stays).map(([name]) => name)).toEqual(["total", "fare", "owed", "people", "files"]);
  expect(fields.cover?.kind).toBe("fact");
  expect(fields.files?.items).toBeUndefined();
});

test("an argument wins over a fact with the same name", () => {
  expect(spec({ total: { type: "integer" } }, { total: 5 }, { total: "$9" }).total).toMatchObject({ kind: "number", stays: true });
});

test("a code call is drawable while a price in the same shape stays in view", () => {
  const tool = { name: "review", description: "Reviews changes", schema: {}, factsSchema: schema({ lines: { type: "array", items: schema({ text: {} }) } }) };
  const stays = (text: string) => drawnSpec(tool, { fields: {}, facts: { lines: [{ text }] } }).fields.lines?.stays;
  expect(stays("const result = await charge(card);")).toBe(false);
  expect(stays("Total: 450 USD")).toBe(true);
  expect(stays("€450")).toBe(true);
});

test("choices keep the tool's own wording, and their real values", () => {
  expect(choicesOf({ enum: ["REQUEST_CHANGES", 2, null] })).toEqual([
    { id: "REQUEST_CHANGES", label: "Request changes", detail: "", value: "REQUEST_CHANGES" },
    { id: "2", label: "2", detail: "", value: 2 },
    { id: "null", label: "Null", detail: "", value: null },
  ]);
  expect(choicesOf({ oneOf: [{ const: "xl", title: "UberXL", description: "6 seats" }, { const: "x" }] })).toEqual([{ id: "xl", label: "UberXL", detail: "6 seats", value: "xl" }, { id: "x", label: "X", detail: "", value: "x" }]);
  expect(choicesOf({ type: "boolean" }).map(({ label, value }) => [label, value])).toEqual([["Yes", true], ["No", false]]);
  expect(choicesOf({ anyOf: [{ const: "a" }, { type: "string" }] })).toEqual([]);
  expect(choicesOf({ enum: [{ a: 1 }] })).toEqual([]);
});

test("choices that read alike show the exact values that distinguish them", () => {
  const values = ["WORK", "work", "read-only", "read_only", "personal"];
  const choices = choicesOf({ enum: values });
  expect(new Set(choices.map(({ label }) => label)).size).toBe(values.length);
  for (const choice of choices.slice(0, 4)) expect(choice.label).toContain(choice.id);
  expect(choices.at(-1)?.label).toBe("Personal");
  const titles = choicesOf({ oneOf: [{ const: 10, title: "Team" }, { const: 11, title: "Team" }] });
  expect(titles[0]?.label).toContain("10");
  expect(titles[1]?.label).toContain("11");
});

test("shared definitions are read, and one that contains itself stops", () => {
  const defs = { Size: { type: "string", enum: ["s", "m"] }, Tree: { type: "object", properties: { child: { $ref: "#/$defs/Tree" } } } };
  const properties = propertiesOf(schema({ size: { $ref: "#/$defs/Size", title: "Shirt size" }, maybe: { anyOf: [{ $ref: "#/$defs/Size" }, { type: "null" }] }, tree: { $ref: "#/$defs/Tree" } }, { $defs: defs }));
  expect(properties.size).toMatchObject({ enum: ["s", "m"], title: "Shirt size" });
  expect(choicesOf(properties.maybe).map(({ id }) => id)).toEqual(["s", "m"]);
  expect(JSON.stringify(properties.tree).length).toBeLessThan(1000);
});

test("only names and shapes go to the model, never a value", () => {
  const sent = JSON.stringify(spec({ note: { type: "string" }, to: { type: "array" } }, { note: "Private words", to: ["Nora Lee"] }, { total: "$45", files: [{ path: "secret.ts" }] }));
  for (const value of ["Private", "Nora", "45", "secret"]) expect(sent).not.toContain(value);
});

test.each([["pull_number", "Pull number"], ["pullNumber", "Pull number"], ["check-in", "Check in"], ["__", "__"], ["URL", "Url"]])("%s reads as %s", (name, label) => {
  expect(readable(name)).toBe(label);
});

test("a drawing may use the tool's own words and plain headings, and nothing that makes a promise", () => {
  const room = drawnSpec({ name: "book_room", app: "Acme Rooms", description: "Free of charge.", schema: schema({ room: { type: "string", oneOf: [{ const: "m", title: "Maple", description: "Never full" }] }, stops: { type: "array", items: { type: "object", properties: { gate: { type: "string" } } } } }) }, { fields: {} });
  for (const fine of ["Acme Rooms", "Book a room", "Maple", "Gates", "Your trip details", "·"]) expect(strangeWords(room, fine)).toEqual([]);
  expect(strangeWords(room, "Free, never full")).toEqual(["free", "never", "full"]);
  expect(strangeWords(room, "Annulation gratuite")).toEqual(["annulation", "gratuite"]);
});
