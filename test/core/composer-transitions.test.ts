import { expect, test } from "vitest";
import { attachment, fillWanted, initialComposer, initialMemory, messageEndsOnClear, uncertainRun, type ComposerEvent } from "../../src/core";
import { config } from "../fixtures/config";
import {
  TEXT, answer, cardOf, committedTo, danaLee, decided, end, forced, ghostOf, line, local, openCard, opened, run, set, startFill, sure, typed,
} from "./composer-helpers";

const action = "send_email";
const fields = { subject: "Q3", body: "Hi", to: [danaLee] };
const confirm = { type: "confirmed" } as const;
const success = { type: "ran", answer: { ok: true, result: "sent" } } as const;
const refusal = { type: "ran", answer: { ok: false, error: "Refused" } } as const;
const dismiss = { type: "dismissed" } as const;
const promote = { type: "promoted" } as const;
const switchTo = { type: "forced", action: "post_message", key: "k-2" } as const;
const ready = () => run(committedTo(action), opened("k-1"), set(fields));

test("only a live ghost promotes and a dismissed suggestion stays hidden", () => {
  const ghost = ghostOf(action, 0.55);
  const shown = run(ghost, promote);
  expect(cardOf(shown)).toMatchObject({ stage: "shown", action, chosenBy: "app", key: null });
  expect(fillWanted(shown, config)).toBeNull();
  expect(run(shown, promote)).toBe(shown);
  const dismissed = run(ghost, dismiss);
  expect(run(dismissed, promote, opened("unused"))).toBe(dismissed);
  expect(run(initialComposer, promote, opened("unused"))).toBe(initialComposer);
});

test("a forced choice distinguishes a shown card, an open card, and a definite refusal", () => {
  const shown = committedTo(action);
  expect(run(shown, forced("constructor"))).toBe(shown);
  expect(cardOf(run(shown, switchTo))).toMatchObject({ key: null, stage: "shown" });
  expect(cardOf(run(ready(), forced("post_message")))).toMatchObject({ key: null, stage: "shown" });
  const failed = run(ready(), confirm, refusal);
  expect(cardOf(run(failed, switchTo))).toMatchObject({ action: switchTo.action, key: switchTo.key, stage: "open", error: null, text: null });
  expect(cardOf(run(failed, confirm))).toMatchObject({ stage: "running", error: null, errorCode: null, fill: null });
});

test("an offer waits for a commitment and choosing the current action preserves its key and edits", () => {
  const open = ready();
  const offered = run(open, decided(sure("post_message")));
  expect(cardOf(offered).offer).toBe("post_message");
  expect(cardOf(run(offered, decided(answer("create_event", 0.55)))).offer).toBe("post_message");
  expect(cardOf(run(offered, decided(sure(action)))).offer).toBeNull();
  const kept = run(offered, { type: "forced", action, key: "unused" });
  expect(kept.dismissed).toBe(false);
  expect(cardOf(kept)).toMatchObject({ stage: "open", key: "k-1", fields, offer: null, chosenBy: "person" });
  expect(attachment(kept)).toEqual({ action, fields, chosenBy: "person" });
});

test("only an explicit choice restores edits after dismissal", () => {
  const dismissed = run(ready(), dismiss);
  expect(run(dismissed, decided(sure(action))).card).toBeNull();
  const restored = run(dismissed, forced(action));
  expect(cardOf(restored)).toMatchObject({ action, fields, key: null, stage: "shown", chosenBy: "person" });
  expect(restored.shelf).toEqual({});
});

test("whitespace clears a suggestion but preserves the active review, refusal or submission", () => {
  const running = run(ready(), confirm);
  const shown = committedTo(action);
  expect(messageEndsOnClear(shown)).toBe(true);
  expect(run(shown, typed("   "))).toEqual({ ...initialComposer, text: "   " });
  for (const state of [ready(), running, run(running, refusal)]) {
    expect(messageEndsOnClear(state)).toBe(false);
    const cleared = run(state, typed("   "));
    expect(cleared.memory).toEqual(initialMemory);
    expect(cardOf(cleared)).toMatchObject({ action, key: "k-1", fields });
    expect(fillWanted(cleared, config)).toBeNull();
  }
});

test("a repeated input, stale decision and repeated open leave the current card untouched", () => {
  const open = run(openCard(action), line({ step: "texts", fields: { subject: "Fresh" }, ms: 3 }));
  expect(run(open, typed(TEXT))).toBe(open);
  expect(run(open, opened("replacement"))).toBe(open);
  expect(run(open, { type: "decided", text: "earlier", decision: sure("post_message") })).toBe(open);
  const again = run(open, decided(sure(action)));
  expect(cardOf(again).fields).toEqual({ subject: "Fresh" });
});

test("offline answers can replace one another until a model or correction takes precedence", () => {
  const offline = answer(action, 0.95, "offline");
  const next = answer("post_message", 0.97, "offline");
  const state = run(initialComposer, typed(TEXT), decided(offline));
  expect(state.heldModel).toBe(false);
  expect(run(state, decided(next)).decision).toEqual(next);
  const pinned = run(state, decided(local(action, "pin")));
  expect(run(pinned, decided(local("post_message", "user"))).decision).toEqual(local("post_message", "user"));
});

test("prefilling waits for the current text and the shown action to agree", () => {
  const shown = committedTo(action);
  expect(fillWanted(shown, config)).toEqual({ action, text: TEXT, now: false });
  expect(fillWanted(run(shown, typed(TEXT + " now")), config)).toBeNull();
  const challenged = run(shown, decided(answer("post_message", 0.8)));
  expect(cardOf(challenged).action).toBe(action);
  expect(fillWanted(challenged, config)).toBeNull();
  const filled = run(shown, startFill(), line(end()));
  expect(cardOf(run(filled, opened("k-1"))).fill?.status).toBe("done");
  expect(cardOf(run(filled, typed("changed"), opened("k-1"))).fill).toBeNull();
});

test("a fill must start on the current text and action and never restart during execution", () => {
  const start = { type: "fillStarted", text: TEXT, action } as const;
  const late: ComposerEvent = { type: "fillLine", text: TEXT, action, line: end() };
  const open = ready();
  expect(run(initialComposer, start, late, { type: "contextAsked", query: null })).toBe(initialComposer);
  expect(run(open, late, { ...start, action: "post_message" }, { ...start, text: "past" })).toBe(open);
  const filling = run(open, start);
  expect(cardOf(filling).fill).toEqual({ status: "filling", text: TEXT, steps: [], set: [] });
  const finished = run(filling, late, confirm);
  expect(cardOf(finished).fill?.status).toBe("done");
  expect(run(finished, start)).toBe(finished);
  expect(fillWanted(finished, config)).toBeNull();
});

test("only the running card accepts a receipt and the receipt locks all fields", () => {
  expect(run(initialComposer, success)).toBe(initialComposer);
  const open = ready();
  expect(run(open, success)).toBe(open);
  const running = run(open, confirm);
  expect(run(running, dismiss, switchTo, set({ subject: "new" }))).toBe(running);
  const done = run(running, success);
  expect(run(done, refusal, set({ subject: "changed" }))).toBe(done);
  expect(cardOf(done)).toMatchObject({ stage: "done", result: "sent", fields });
});

test("both ways to report uncertain delivery lock editing, switching and replay until checked", () => {
  for (const event of [{ ...refusal, mayHaveRun: true }, { type: "ran" as const, answer: uncertainRun }]) {
    const failed = run(ready(), confirm, event);
    expect(cardOf(failed)).toMatchObject({ stage: "failed", error: uncertainRun.error, errorCode: "may_have_run" });
    expect(run(failed, switchTo, set({ subject: "changed" }))).toBe(failed);
    const checking = run(failed, confirm);
    expect(cardOf(checking)).toMatchObject({ stage: "running", key: "k-1", errorCode: "may_have_run", fields });
    expect(cardOf(run(checking, refusal)).errorCode).toBe("may_have_run");
    expect(cardOf(run(checking, { ...refusal, answer: { ...refusal.answer, mayHaveRun: false } })).errorCode).toBe("did_not_run");
  }
});
