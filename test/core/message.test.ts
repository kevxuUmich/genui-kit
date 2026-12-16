import { expect, test } from "vitest";
import { canConfirm, fillWanted, keyIntent, type JsonObject } from "../../src/core";
import { lineOf } from "../../src/react/card-view";
import { config } from "../fixtures/config";
import { TEXT, answer, cardOf, committedTo, danaLee, decided, openCard, run, set, startFill, sure, typed } from "./composer-helpers";

const ran = (ok: boolean) => ({ type: "ran" as const, answer: ok ? { ok: true as const, result: null } : { ok: false as const, error: "no" } });
const complete: JsonObject = { to: [danaLee], subject: "Q3", body: "Here it is." };

test("a keystroke undone during a fill fills the card again", () => {
  const open = run(openCard("send_email"), typed(`${TEXT}x`), typed(TEXT));
  expect(fillWanted(open, config)).toEqual({ text: TEXT, action: "send_email", now: false });
  const shown = run(committedTo("send_email"), startFill(), typed(`${TEXT}x`), typed(TEXT), decided(sure("send_email")));
  expect(fillWanted(shown, config)).toEqual({ text: TEXT, action: "send_email", now: false });
});

test("clearing the composer ends the message: no edit, dismissal or held model answer carries over", () => {
  const edited = run(committedTo("send_email"), set({ subject: "Q3 numbers for Dana" }), typed(""), typed("email sam about lunch"), decided(sure("send_email")));
  expect(cardOf(edited)).toMatchObject({ fields: {}, mine: [] });
  const dismissed = run(committedTo("send_email"), { type: "dismissed" }, typed(""), typed("lunch with sam friday at noon"), decided(sure("create_event")));
  expect(cardOf(dismissed).action).toBe("create_event");
  const offline = answer("create_event", 0.95, "offline");
  expect(run(committedTo("send_email"), typed(""), typed("lunch with sam friday at noon"), decided(offline)).decision).toEqual(offline);
});

test("text typed during a run is kept when it succeeds, and a failed card keeps the text it was confirmed with", () => {
  const ready = run(openCard("send_email"), set(complete));
  expect(canConfirm(cardOf(ready), config)).toBe(true);
  const running = run(ready, { type: "confirmed" }, typed("also tell sam the numbers are in"));
  expect(run(running, ran(true)).text).toBe("also tell sam the numbers are in");
  const failed = run(running, ran(false));
  expect(cardOf(failed).text).toBe(TEXT);
  expect(fillWanted(failed, config)).toBeNull();
  expect(cardOf(run(failed, { type: "confirmed" })).text).toBe(TEXT);
  expect(run(ready, { type: "confirmed" }, ran(true)).text).toBe("");
});

test("after a run, Enter sends what was typed during it, and Esc on the record leaves the next message its cards", () => {
  const enter = { key: "Enter", mod: false, shift: false, composing: false, popover: false };
  const done = run(openCard("send_email"), set(complete), { type: "confirmed" }, typed("also tell sam"), ran(true));
  expect(keyIntent(enter, done, config)).toBe("send");
  const next = run(openCard("send_email"), set(complete), { type: "confirmed" }, ran(true), { type: "dismissed" });
  expect(cardOf(run(next, typed("lunch with sam friday at noon"), decided(sure("create_event")))).action).toBe("create_event");
});

test("picking the offered action on an open card opens the new card at once", () => {
  const offered = run(openCard("send_email"), decided(sure("post_message")));
  expect(cardOf(offered).offer).toBe("post_message");
  const switched = run(offered, { type: "forced", action: "post_message", key: "k-2" });
  expect(cardOf(switched)).toMatchObject({ action: "post_message", stage: "open", key: "k-2", fill: null });
  expect(fillWanted(switched, config)).toEqual({ text: TEXT, action: "post_message", now: true });
});

test("the decision line dims rather than vanishing while the next decision is asked", () => {
  const asking = run(committedTo("send_email"), typed(`${TEXT} today`));
  expect(asking.decision).toBeNull();
  expect(lineOf(asking)).toMatchObject({ action: "send_email", p1: 0.9, stale: true });
  expect(lineOf(run(asking, decided(sure("send_email", 0.8))))).toMatchObject({ p1: 0.8, stale: false });
  expect(lineOf(run(asking, typed("")))).toBeNull();
});
