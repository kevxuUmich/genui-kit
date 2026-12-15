import { expect, test } from "vitest";
import { attachment, canConfirm, contextWanted, fillWanted, initialComposer, type ComposerEvent, type GenuiConfig, type JsonObject, type JsonValue } from "../../src/core";
import { config } from "../fixtures/config";
import {
  TEXT, answer, cardOf, committedTo, cut, danaLee, danaOrtiz, decided, end, forced, ghostOf, line, local, opened, openCard, picked, q3Deck, refill, run, runWith,
  set, startFill, sure, typed, zed,
} from "./composer-helpers";

const texts = (fields: JsonObject) => ({ step: "texts" as const, fields, ms: 5 });
const found = (field: string, query: string, value: typeof danaLee) => ({ step: "lookup" as const, field, query, value, ms: 3 });

test("a fill line for another text or action is dropped", () => {
  const s = openCard("send_email");
  const otherText: ComposerEvent = { type: "fillLine", text: "email dana", action: "send_email", line: texts({ subject: "No" }) };
  const otherAction: ComposerEvent = { type: "fillLine", text: s.text, action: "post_message", line: texts({ message: "No" }) };
  expect(run(s, otherText, otherAction)).toBe(s);
});

test("a field the person set survives every later step of the fill", () => {
  let s = run(openCard("send_email"), set({ subject: "Mine" }), line(texts({ subject: "Q3", body: "Hi" })), line(end()));
  expect(cardOf(s).fields).toMatchObject({ subject: "Mine", body: "Hi" });
  s = run(s, typed("email dana the q3 deck today"), refill(texts({ subject: "Today", body: "Hi, today" }), end()));
  expect(cardOf(s).fields).toMatchObject({ subject: "Mine", body: "Hi, today" });
});

test("a lookup appends to a many field once, and a refill keeps only what it found", () => {
  let s = run(openCard("send_email"), line(found("to", "dana", danaLee)), line(found("to", "dana", danaLee)), line(found("to", "zed", zed)));
  s = run(s, line(found("attachment", "q3 deck", q3Deck)), line(end()));
  expect(cardOf(s).fields).toMatchObject({ to: [danaLee, zed], attachment: q3Deck });
  s = run(s, typed("email zed the notes"), refill(found("to", "zed", zed), end()));
  expect(cardOf(s).fields).toEqual({ to: [zed] });
});

test("a cut stream keeps what arrived, stops filling, and confirms once the person completes it", () => {
  let s = run(openCard("send_email"), line(texts({ subject: "Q3" })), line(found("to", "dana", danaLee)), cut());
  expect(cardOf(s)).toMatchObject({ fields: { subject: "Q3", to: [danaLee] }, fill: { status: "cut" } });
  expect(fillWanted(s, config)).toBeNull();
  expect(canConfirm(cardOf(s), config)).toBe(false);
  s = run(s, set({ body: "Here it is." }));
  expect(canConfirm(cardOf(s), config)).toBe(true);
});

test("typing while the card is open keeps it open and fills around the person's edits", () => {
  const before = run(openCard("send_email"), line(texts({ subject: "Q3", body: "Hi" })), set({ subject: "Mine" }));
  let s = run(before, typed("email dana the q3 deck now"));
  expect(cardOf(s)).toMatchObject({ stage: "open", fill: { status: "cut" } });
  const late: ComposerEvent = { type: "fillLine", text: before.text, action: "send_email", line: texts({ body: "Late" }) };
  expect(run(s, late)).toBe(s);
  expect(fillWanted(s, config)).toEqual({ text: "email dana the q3 deck now", action: "send_email", now: false });
  s = run(s, refill(texts({ subject: "Now", body: "Hi, now" }), end()));
  expect(cardOf(s).fields).toMatchObject({ subject: "Mine", body: "Hi, now" });
});

test("a replaced card comes back with the person's edits when its action commits again", () => {
  let s = run(committedTo("send_email"), set({ subject: "Mine" }), typed("post in team the q3 deck"), decided(sure("post_message")));
  expect(cardOf(s).action).toBe("post_message");
  s = run(s, typed("email dana the q3 deck again"), decided(sure("send_email")));
  expect(cardOf(s)).toMatchObject({ action: "send_email", stage: "shown", fields: { subject: "Mine" }, mine: ["subject"] });
});

test("after a model answer, an offline answer in the same message changes nothing", () => {
  const s = run(committedTo("send_email"), typed("email dana the q3 deck later"));
  expect(run(s, decided(answer("post_message", 0.95, "offline")))).toBe(s);
});

test("Enter before the decision opens the card shown, and a different top action is offered, not switched", () => {
  const s = run(ghostOf("send_email", 0.66), typed(`${TEXT} please`), opened("k-1"), decided(sure("post_message", 0.9)));
  expect(s.card).toMatchObject({ action: "send_email", stage: "open", key: "k-1", offer: "post_message" });
  expect(fillWanted(s, config)).toEqual({ text: `${TEXT} please`, action: "send_email", now: true });
});

test("a pin commits at once, and only a model at challengerOverride offers another action", () => {
  const pinned = run(initialComposer, typed("send an email to the team"), decided(local("send_email", "pin")));
  expect(pinned.card).toMatchObject({ action: "send_email", stage: "shown", chosenBy: "app", offer: null });
  expect(fillWanted(pinned, config)).toEqual({ text: "send an email to the team", action: "send_email", now: false });
  expect(run(pinned, decided(answer("post_message", 0.8))).card).toMatchObject({ action: "send_email", offer: null });
  expect(run(pinned, decided(answer("post_message", 0.95, "offline"))).card).toMatchObject({ action: "send_email", offer: null });
  expect(run(pinned, decided(answer("post_message", 0.9))).card).toMatchObject({ action: "send_email", offer: "post_message" });
});

test("a correction's action holds for its text", () => {
  let s = run(initialComposer, typed(TEXT), decided(local("post_message", "user")), decided(sure("send_email", 0.95)));
  expect(s.card).toMatchObject({ action: "post_message", offer: null });
  s = run(s, typed(`${TEXT} now`), decided(sure("send_email", 0.95)));
  expect(cardOf(s).action).toBe("send_email");
});

test("Confirm waits for required fields and open picks, never for context", () => {
  const candidates = { step: "lookup" as const, field: "to", query: "dana", candidates: [danaLee, danaOrtiz], ms: 4 };
  let s = run(openCard("send_email"), line(texts({ subject: "Q3", body: "Hi" })), line(candidates), line(end(["to"])));
  s = run(s, { type: "contextAsked", query: { thread: "t-1" } });
  expect(canConfirm(cardOf(s), config)).toBe(false);
  s = run(s, picked("to", danaLee));
  expect(cardOf(s)).toMatchObject({ fields: { to: [danaLee] }, picks: {}, context: undefined, mine: ["to"] });
  expect(canConfirm(cardOf(s), config)).toBe(true);
  expect(canConfirm(cardOf(run(committedTo("send_email"), set({ to: [danaLee], subject: "Q3", body: "Hi" }))), config)).toBe(false);
});

test("context is asked when the card first shows, then only when its query's value changes", () => {
  const contextQuery = (fields: JsonObject): JsonValue | null => (typeof fields["start"] === "string" ? { day: fields["start"].slice(0, 10) } : null);
  const cfg: GenuiConfig = { ...config, actions: { ...config.actions, create_event: { ...config.actions.create_event, contextQuery } } };
  let s = runWith(cfg, initialComposer, typed("lunch with sam friday at noon"), decided(sure("create_event")));
  expect(contextWanted(s, cfg)).toEqual({ action: "create_event", query: null });
  s = runWith(cfg, s, { type: "contextAsked", query: null });
  expect(contextWanted(s, cfg)).toBeNull();
  s = runWith(cfg, s, set({ start: "2026-12-18T12:00" }));
  expect(contextWanted(s, cfg)).toEqual({ action: "create_event", query: { day: "2026-12-18" } });
  s = runWith(cfg, s, { type: "contextAsked", query: { day: "2026-12-18" } }, set({ start: "2026-12-18T15:00", title: "Lunch" }));
  expect(contextWanted(s, cfg)).toBeNull();
  s = runWith(cfg, s, set({ start: "2026-12-19T12:00" }));
  expect(contextWanted(s, cfg)).toEqual({ action: "create_event", query: { day: "2026-12-19" } });
});

test("a contextQuery that throws on half-filled fields asks with no query", () => {
  const contextQuery = (fields: JsonObject): JsonValue | null => {
    if (typeof fields["start"] !== "string") throw new TypeError("start is not set yet");
    return fields["start"];
  };
  const cfg: GenuiConfig = { ...config, actions: { ...config.actions, create_event: { ...config.actions.create_event, contextQuery } } };
  expect(contextWanted(runWith(cfg, initialComposer, typed("lunch with sam"), decided(sure("create_event"))), cfg)).toEqual({ action: "create_event", query: null });
});

test("a context answer for an old query is dropped, and a failed one leaves the card without context", () => {
  const you = { id: "acct-1", label: "you@company.example" };
  let s = run(committedTo("send_email"), { type: "contextAsked", query: { n: 1 } }, { type: "contextAsked", query: { n: 2 } });
  s = run(s, { type: "contextAnswered", query: { n: 1 }, answer: { context: { busy: 1 }, account: you } });
  expect(cardOf(s)).toMatchObject({ context: undefined, account: null });
  s = run(s, { type: "contextAnswered", query: { n: 2 }, answer: { context: { busy: 2 }, account: you } });
  expect(cardOf(s)).toMatchObject({ context: { busy: 2 }, account: you });
  s = run(s, { type: "contextAsked", query: { n: 3 } }, { type: "contextFailed", query: { n: 3 } });
  expect(cardOf(s)).toMatchObject({ context: undefined, account: you });
});

test("dismiss hides the card for the rest of the message", () => {
  const s = run(committedTo("send_email"), { type: "dismissed" }, typed(`${TEXT} now`), decided(sure("send_email", 0.95)));
  expect(s).toMatchObject({ card: null, dismissed: true });
  expect(attachment(s)).toBeNull();
  expect(run(s, { type: "sent" })).toEqual(initialComposer);
});

test("only a pick makes the attachment the person's choice", () => {
  expect(attachment(run(committedTo("send_email")))?.chosenBy).toBe("app");
  expect(attachment(run(committedTo("send_email"), forced("post_message")))?.chosenBy).toBe("person");
});

test("a run that succeeds empties the text and the next keystroke starts a new message; one that fails can confirm again", () => {
  const ready = run(openCard("send_email"), set({ to: [danaLee], subject: "Q3", body: "Hi" }), { type: "confirmed" });
  expect(cardOf(ready).stage).toBe("running");
  const failed = run(ready, { type: "ran", answer: { ok: false, error: "The action did not run." } });
  expect(cardOf(failed)).toMatchObject({ stage: "failed", error: "The action did not run." });
  expect(cardOf(run(failed, { type: "confirmed" })).stage).toBe("running");
  const done = run(ready, { type: "ran", answer: { ok: true, result: { id: "msg-1" } } });
  expect(done).toMatchObject({ text: "", card: { stage: "done", result: { id: "msg-1" } } });
  expect(run(done, typed("n"))).toEqual({ ...initialComposer, text: "n" });
});

test("a forced card fills without waiting for the decision to agree", () => {
  const s = run(committedTo("send_email"), forced("create_event"), startFill());
  expect(cardOf(s)).toMatchObject({ action: "create_event", chosenBy: "person", fill: { status: "filling" } });
  expect(fillWanted(run(committedTo("send_email"), forced("create_event")), config)).toEqual({ text: TEXT, action: "create_event", now: false });
});
