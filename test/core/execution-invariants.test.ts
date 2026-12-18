import { expect, test } from "vitest";
import { attachment, canConfirm, keyIntent, type ComposerEvent, type ComposerState, type FillLine } from "../../src/core";
import { fieldsSchema } from "../../src/server";
import { config } from "../fixtures/config";
import { TEXT, cardOf, cut, danaLee, end, forced, line, openCard, opened, q3Deck, refill, run, set, startFill, typed, zed, type Step } from "./composer-helpers";

const action = "send_email";
const text = "email zed instead";
const old = [
  { step: "texts", fields: { subject: "Old", body: "Hello Dana" }, ms: 1 },
  { step: "lookup", field: "to", value: danaLee, query: "dana", ms: 1 },
  { step: "lookup", field: "attachment", value: q3Deck, query: "deck", ms: 1 },
] satisfies [FillLine, ...FillLine[]];
const body: FillLine = { step: "texts", fields: { subject: "New", body: "Hello Zed" }, ms: 2 };
const recipient: FillLine = { step: "lookup", field: "to", value: zed, query: "zed", ms: 2 };
const enter = { key: "Enter", mod: false, shift: false, composing: false, popover: false };
const schema = fieldsSchema(config.actions.send_email);

function verify(state: ComposerState, path: string) {
  const card = cardOf(state);
  const fields = card.fields;
  expect(fields["subject"], path).toBe("Personal");
  expect(fields["attachment"], path).toBeUndefined();
  expect(attachment(state)?.fields, path).toEqual(fields);
  if (fields["to"] !== undefined) expect(fields["to"], path).toEqual([zed]);
  if (fields["body"] !== undefined) expect(fields["body"], path).toBe("Hello Zed");
  const ready = fields["body"] === "Hello Zed" && fields["to"] !== undefined;
  expect(canConfirm(card, config), path).toBe(ready);
  expect(keyIntent(enter, state, config), path).toBe(ready ? "confirm" : null);
  expect(cardOf(run(state, { type: "confirmed" })).stage, path).toBe(ready ? "running" : "open");
  if (ready) expect(schema.safeParse(fields).success, path).toBe(true);
}

function schedules(state: ComposerState, remaining: Record<string, Step>, path: string) {
  verify(state, path);
  for (const [name, event] of Object.entries(remaining)) {
    const rest = Object.fromEntries(Object.entries(remaining).filter(([other]) => other !== name));
    schedules(run(state, event), rest, path + " > " + name);
  }
}

test("every prefix of a refill, including interrupted and out-of-order replies, uses only current generated fields", () => {
  const late: ComposerEvent = { type: "fillLine", action, text: TEXT, line: old[0] };
  const events = { body: line(body), recipient: line(recipient), late, cut: cut(), end: line(end()) };
  for (const finish of [[], [line(end())], [cut()]]) {
    const previous = run(openCard(action), refill(...old), ...finish, set({ subject: "Personal" }));
    const changed = run(previous, typed(text));
    verify(changed, "before debounce");
    schedules(run(changed, startFill()), events, cardOf(previous).fill?.status ?? "");
  }
});

test("switching actions and returning cannot revive an obsolete submission", () => {
  const before = run(openCard(action), refill(...old, end()), set({ subject: "Personal" }));
  const back = run(before, forced("post_message"), typed(text), forced(action), opened("second-key"));
  verify(back, "restored");
});

test("every editable field shape accepted by Confirm also passes the server contract", () => {
  const base = run(openCard(action), refill(...old, end()));
  for (const name of Object.keys(config.actions.send_email.fields)) {
    for (const value of [null, "", "   ", "valid", 42, false, [], {}, danaLee, [danaLee], [null], { ...danaLee, extra: true }]) {
      const card = cardOf(run(base, set({ [name]: value })));
      expect(canConfirm(card, config), JSON.stringify([name, value])).toBe(schema.safeParse(card.fields).success);
    }
  }
});

test("changing the prompt after a definite refusal requires a fresh fill", () => {
  const ready = run(openCard(action), refill(...old, end()), set({ subject: "Personal" }));
  const refused = run(ready, { type: "confirmed" }, { type: "ran", answer: { ok: false, error: "Refused" } });
  const revised = run(refused, typed(text));
  verify(revised, "new prompt after refusal");
  const refilled = run(revised, refill(body, recipient, end()), { type: "confirmed" });
  expect(cardOf(refilled)).toMatchObject({ stage: "running", text, fields: { to: [zed], subject: "Personal" } });
});
