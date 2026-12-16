import { expect, test } from "vitest";
import { changesBetween, fieldsFromSchema, rankCandidates, type Candidate } from "../../src/core";

const schema = {
  type: "object",
  properties: { to: { type: "string", title: "To" }, subject: { type: "string", description: "Subject line" }, cc: { type: "string" } },
};
const cand = (label: string, detail: string): Candidate => ({ id: detail, label, detail, value: detail });

test("a row per argument that will be written, in the schema's order, labelled by title, description or name", () => {
  expect(fieldsFromSchema(schema, { subject: "Q3", to: "dana" })).toEqual([
    { name: "to", label: "To", value: "dana" },
    { name: "subject", label: "Subject line", value: "Q3" },
  ]);
});

test("an edited argument carries what it was", () => {
  expect(fieldsFromSchema(schema, { subject: "B" }, { subject: "A" })).toEqual([
    { name: "subject", label: "Subject line", value: "B", before: "A" },
  ]);
});

test("changes compare values, not key order", () => {
  expect(changesBetween({ a: { x: 1, y: 2 }, b: 1 }, { a: { y: 2, x: 1 }, b: 2 })).toEqual([{ field: "b", before: 1, after: 2 }]);
});

test("candidates rank by exact name, then the message's words in their detail, then the binding's order", () => {
  const lee = cand("Dana Lee", "dana.lee@company.example");
  const ortiz = cand("Dana Ortiz", "dana.ortiz@company.example");
  expect(rankCandidates([lee, ortiz], "dana ortiz", "email dana ortiz")).toEqual([ortiz, lee]);
  expect(rankCandidates([lee, ortiz], "dana", "email dana at ortiz")).toEqual([ortiz, lee]);
  expect(rankCandidates([lee, ortiz], "dana", "email dana")).toEqual([lee, ortiz]);
});

test("an argument the schema does not name still gets a row, after the named ones", () => {
  expect(fieldsFromSchema(schema, { extra: 1, to: "dana" })).toEqual([
    { name: "to", label: "To", value: "dana" },
    { name: "extra", label: "extra", value: 1 },
  ]);
});

test("a value missing on one side of a change is null", () => {
  expect(changesBetween({ a: 1 }, { b: 2 })).toEqual([
    { field: "a", before: 1, after: null },
    { field: "b", before: null, after: 2 },
  ]);
});

test("an argument named like an object built-in still shows, and a property it does not set never does", () => {
  const schema = { type: "object", properties: { subject: { title: "Subject" }, toString: { title: "Text" } } };
  expect(fieldsFromSchema(schema, { subject: "Q3", constructor: "x" })).toEqual([
    { name: "subject", label: "Subject", value: "Q3" },
    { name: "constructor", label: "constructor", value: "x" },
  ]);
});
