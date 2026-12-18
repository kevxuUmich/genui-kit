import { expect, test } from "vitest";
import { canConfirm, hasValue, missingFields, validField, type JsonValue } from "../../src/core";
import { fieldsSchema } from "../../src/server";
import { config } from "../fixtures/config";
import { cardOf, danaLee, openCard, q3Deck, run, set } from "./composer-helpers";

const complete = { subject: "Q3", body: "Hi", to: [danaLee], attachment: q3Deck };

test("null, blank text and empty lists are missing while false and zero are values", () => {
  for (const empty of [undefined, null, "", " \t", []]) expect(hasValue(empty)).toBe(false);
  for (const present of [false, 0, " Hi ", [danaLee]]) expect(hasValue(present)).toBe(true);
  const card = cardOf(run(openCard("send_email"), set({ to: [], subject: "  ", body: null })));
  expect(missingFields(card, config)).toEqual(["to", "subject", "body"]);
  expect(missingFields({ ...card, action: "retired" }, config)).toEqual([]);
});

test("each candidate in a list needs its own id, label, detail and value", () => {
  const invalid: JsonValue[] = [
    null, true, "Dana", { ...danaLee, id: 1 }, { ...danaLee, label: null }, { ...danaLee, detail: {} },
    { ...danaLee, source: "forged" }, { id: "dana", label: "Dana", detail: "dana", source: "no value" },
  ];
  const { to, attachment } = config.actions.send_email.fields;
  for (const bad of invalid) {
    expect(validField(to, [danaLee, bad]), JSON.stringify(bad)).toBe(false);
    expect(validField(attachment, bad)).toBe(bad === null);
  }
  expect(validField(to, danaLee)).toBe(false);
  expect(validField(attachment, [q3Deck])).toBe(false);
  expect(validField(to, [danaLee, { ...danaLee, value: null }])).toBe(true);
  expect(validField(config.actions.create_event.fields.guests, [])).toBe(true);
});

test("a restored card with an extra field or a retired action cannot run", () => {
  const card = cardOf(run(openCard("send_email"), set(complete)));
  expect(canConfirm(card, config)).toBe(true);
  const schema = fieldsSchema(config.actions.send_email);
  for (const fields of [{ ...complete, bcc: [danaLee] }, { ...complete, to: [danaLee, {}] }, { ...complete, attachment: [q3Deck] }]) {
    expect(canConfirm({ ...card, fields }, config)).toBe(false);
    expect(schema.safeParse(fields).success).toBe(false);
  }
  expect(canConfirm({ ...card, action: "retired" }, config)).toBe(false);
});
