import { expect, test } from "vitest";
import { canConfirm, invalidFields, missingFields, type ActionSpec, type GenuiConfig, type JsonObject } from "../../src/core";
import { newCard } from "../../src/core/composer/card";
import { createHandler, fieldsSchema, validateConfig } from "../../src/server";
import { bindings, fill, lines } from "../server/request";

const spec = (required: (fields: JsonObject) => boolean): ActionSpec => ({
  label: "Answer",
  criterion: "Answering an invitation",
  examples: [],
  fields: {
    answer: { label: "Answer", kind: "parsed", required: true },
    reply: { label: "Reply", kind: "text", required },
  },
  parse: (text) => ({ answer: text }),
});
const declines = spec(({ answer }) => answer === "no");
const throws = spec(() => { throw new Error("no rule"); });
const configOf = (action: ActionSpec): GenuiConfig => ({ question: "q", none: "n", actions: { answer: action } });

function verdictsOn(action: ActionSpec, fields: JsonObject) {
  const card = { ...newCard("answer", "app"), stage: "open" as const, fields };
  return {
    missing: missingFields(card, configOf(action)),
    invalid: invalidFields(action, fields),
    confirms: canConfirm(card, configOf(action)),
    accepted: fieldsSchema(action).safeParse(fields).success,
  };
}
const wanted = { missing: ["reply"], invalid: ["reply"], confirms: false, accepted: false };
const ready = { missing: [], invalid: [], confirms: true, accepted: true };

test("a field can be required by what the others hold, and the card and the server agree", () => {
  expect(verdictsOn(declines, { answer: "no" })).toEqual(wanted);
  expect(verdictsOn(declines, { answer: "no", reply: "  " })).toEqual(wanted);
  expect(verdictsOn(declines, { answer: "no", reply: null })).toEqual(wanted);
  expect(verdictsOn(declines, { answer: "no", reply: "I'm away" })).toEqual(ready);
  expect(verdictsOn(declines, { answer: "yes" })).toEqual(ready);
  expect(verdictsOn(declines, { answer: "yes", reply: "" })).toEqual(ready);
});

test("a rule that throws leaves the field required", () => {
  expect(verdictsOn(throws, { answer: "yes" })).toEqual(wanted);
  expect(verdictsOn(throws, { answer: "yes", reply: "See you there" })).toEqual(ready);
});

test("the config takes a rule and refuses anything else", () => {
  expect(() => { validateConfig(configOf(declines)); }).not.toThrow();
  const written = { ...declines, fields: { reply: { label: "Reply", kind: "text", required: "yes" as never } } } satisfies ActionSpec;
  expect(() => { validateConfig(configOf(written)); }).toThrow(/required/u);
});

test("the end of a fill names the field only when what was read calls for it", async () => {
  const handler = createHandler(configOf(declines), bindings());
  expect((await lines(await handler(fill("no", "answer")))).at(-1)).toEqual({ step: "end", complete: false, missing: ["reply"], picks: [] });
  expect((await lines(await handler(fill("yes", "answer")))).at(-1)).toEqual({ step: "end", complete: true, missing: [], picks: [] });
});

test("a rule reads a list field as a list while the fill is still arriving", async () => {
  const person = (query: string) => ({ id: query, label: query, detail: query, value: query });
  const party: ActionSpec = {
    ...declines,
    fields: {
      guests: { label: "Guests", kind: "entity", lookup: "contact", many: true },
      room: { label: "Room", kind: "parsed", required: ({ guests }) => Array.isArray(guests) && guests.length > 1 },
    },
  };
  const write = { entities: async (input: { text: string }) => ({ guests: input.text.split(" ") }), texts: async () => null };
  const lookup = { contact: async (query: string) => [person(query)] };
  const handler = createHandler(configOf(party), bindings({ write, lookup }));
  expect((await lines(await handler(fill("nora", "answer")))).at(-1)).toMatchObject({ missing: [] });
  expect((await lines(await handler(fill("nora sam", "answer")))).at(-1)).toMatchObject({ missing: ["room"] });
});

test("the end of a fill preserves explicit empty values when evaluating conditions", async () => {
  const action = { ...spec((fields) => fields.answer === null), parse: () => ({ answer: null }) };
  const handler = createHandler(configOf(action), bindings());
  expect((await lines(await handler(fill("no", "answer")))).at(-1)).toMatchObject({ missing: ["answer", "reply"] });
});
