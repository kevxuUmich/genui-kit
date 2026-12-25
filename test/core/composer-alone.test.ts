import { expect, test } from "vitest";
import { initialComposer, uncertainRun, type ComposerEvent, type ComposerState, type FillLine, type GenuiConfig, type JsonObject, type Reason } from "../../src/core";
import { readyAlone, reasonsToAsk, runsAlone } from "../../src/core/composer/view";
import { config } from "../fixtures/config";
import { cardOf, cut, danaLee, decided, end, forced, line, opened, picked, runWith, set, startFill, sure, typed, zed, type Step } from "./composer-helpers";

const TEXT = "hold friday 2 to 3 for focus";
const event = config.actions.create_event;
const guests = (fields: JsonObject) => ({ reaches: Array.isArray(fields["guests"]) && fields["guests"].length > 0 ? [{ id: danaLee.id, label: danaLee.label }] : [] });
const withEvent = (patch: Partial<GenuiConfig["actions"][string]>): GenuiConfig => ({ ...config, actions: { ...config.actions, create_event: { ...event, effects: guests, undo: "binding", ...patch } } });
const cfg = withEvent({});
const run = (state: ComposerState, ...steps: Step[]) => runWith(cfg, state, ...steps);
const fields = { title: "Focus time", start: "2026-12-25T14:00", end: "2026-12-25T15:00" };
const texts: FillLine = { step: "texts", fields, ms: 700 };
const alone = (action = "create_event"): ComposerEvent => ({ type: "opened", key: "k-1", alone: action });
const shown = () => run(initialComposer, typed(TEXT), decided(sure("create_event")));
const armed = () => run(shown(), alone(), startFill());
const ready = () => run(armed(), line(texts), line(end()));
const social: Reason = { kind: "social", reaches: [{ id: danaLee.id, label: danaLee.label }] };
const refusal: ComposerEvent = { type: "ran", answer: { ok: false, mayHaveRun: false, error: "Ask first.", reasons: [social] } };

const question: FillLine = { step: "lookup", field: "guests", query: "someone", candidates: [danaLee, zed], ms: 4 };

test("a card is ready alone only once the fill for its own text is done", () => {
  const states = [armed(), run(armed(), line(texts)), run(armed(), line(texts), cut()), { ...ready(), text: "something else" }, run(shown(), opened("k-1"), startFill(), line(texts), line(end())), run(armed(), line(texts), line(question), line(end(["guests"])))];
  expect(states.map((state) => readyAlone(state, cfg, true))).toEqual(states.map(() => null));
  expect(readyAlone(ready(), cfg, true)).toMatchObject({ action: "create_event", fields });
  expect(readyAlone(ready(), cfg, false)).toBeNull();
});

test("Enter arms only the action the person saw", () => {
  expect(cardOf(run(shown(), alone("post_message"))).alone).toBe(false);
  expect(cardOf(run(shown(), alone())).alone).toBe(true);
});

test.each<[string, Step[]]>([
  ["an edit", [set({ title: "Deep work" })]],
  ["an edit that changes nothing", [set({ title: "Focus time" })]],
  ["a pick", [line(question), picked("guests", danaLee)]],
  ["typing", [typed(`${TEXT} please`)]],
  ["another action and back", [forced("post_message"), forced("create_event")]],
  ["a dismiss and a return", [{ type: "dismissed" }, forced("create_event")]],
  ["a confirm", [{ type: "confirmed" }]],
])("%s stops it running alone", (_name, steps) => {
  expect(cardOf(run(armed(), line(texts), ...steps)).alone).toBe(false);
});

test("a field the action does not have, and choosing the same action again, change nothing", () => {
  expect(cardOf(run(armed(), set({ colour: "red" }), forced("create_event"))).alone).toBe(true);
});

test("a refusal reopens the card with the server's reasons, and it never runs alone again", () => {
  const back = run(ready(), { type: "confirmed" }, refusal);
  expect(cardOf(back)).toMatchObject({ stage: "open", key: "k-1", text: null, fields, refused: [social], alone: false, error: null, errorCode: null });
  expect(runsAlone(cardOf(back), cfg, true)).toBe(false);
  const edited = run(back, set({ title: "Deep work" }));
  expect(cardOf(edited).refused).toEqual([]);
  expect(runsAlone(cardOf(edited), cfg, true)).toBe(false);
  const returned = run(back, { type: "dismissed" }, forced("create_event"), alone(), startFill(), line(texts), line(end()));
  expect(runsAlone(cardOf(returned), cfg, true)).toBe(false);
  expect(readyAlone(returned, cfg, true)).toBeNull();
});

test("a refusal after the text moved on drops what the old text filled and keeps the person's edits", () => {
  const edited = run(ready(), set({ title: "Deep work" }), { type: "confirmed" }, typed("hold friday 4 to 5"), refusal);
  expect(cardOf(edited)).toMatchObject({ stage: "open", text: null, fields: { title: "Deep work" }, fill: { status: "stale" }, refused: [] });
});

test("an answer that may have run is never treated as a refusal", () => {
  const unsure = run(ready(), { type: "confirmed" }, { type: "ran", answer: { ...uncertainRun, reasons: [social] } });
  expect(cardOf(unsure)).toMatchObject({ stage: "failed", errorCode: "may_have_run", refused: null });
});

test("while fields are arriving only what is known can stop it, and after that a missing field does", () => {
  const reasons = (state: ComposerState) => reasonsToAsk(cardOf(state), cfg, true);
  expect(reasons(shown())).toEqual([]);
  expect(reasons(run(armed(), line({ step: "lookup", field: "guests", query: "dana", value: danaLee, ms: 4 })))).toEqual([social]);
  expect(reasons(run(armed(), line(end())))).toEqual([{ kind: "incomplete", fields: ["title", "start", "end"] }]);
  expect(reasons(run(armed(), cut()))).toEqual([{ kind: "incomplete", fields: ["title", "start", "end"] }]);
});

test("effects that cannot be read from half the fields do not stop it until every field is in", () => {
  const strict = withEvent({ effects: (values) => ({ item: { id: "event", label: (values["title"] as string).trim() } }) });
  expect(runsAlone(cardOf(armed()), strict, true)).toBe(true);
  expect(readyAlone(ready(), strict, true)).not.toBeNull();
});

test.each<[string, GenuiConfig, Reason[]]>([
  ["always asks", withEvent({ alwaysAsk: true }), [{ kind: "always_asks" }]],
  ["spends money", withEvent({ effects: () => ({ money: { amount: 5, currency: "USD" } }) }), [{ kind: "money", money: { amount: 5, currency: "USD" } }]],
  ["cannot be undone", { ...config, actions: { ...config.actions, create_event: { ...event, effects: guests } } }, [{ kind: "irreversible" }]],
  ["was never described", { ...config, actions: { ...config.actions, create_event: { ...event, undo: "binding" } } }, [{ kind: "undescribed" }]],
  ["cannot describe itself once filled", withEvent({ effects: () => { throw new Error("no"); } }), [{ kind: "undescribed" }]],
])("an action that %s never runs alone", (_name, each, reasons) => {
  const state = runWith(each, ready());
  expect(reasonsToAsk(cardOf(state), each, true)).toEqual(reasons);
  expect(readyAlone(state, each, true)).toBeNull();
});

test("an action that changes nothing needs no undo", () => {
  const harmless = withEvent({ undo: "not_needed" });
  expect(readyAlone(ready(), harmless, false)).not.toBeNull();
  const done = runWith(harmless, ready(), { type: "confirmed" }, { type: "ran", answer: { ok: true, result: null } });
  expect(cardOf(done).undo).toBe("none");
});

test("an undo moves from ready to undone, can be retried after it fails, and ignores another card's answer", () => {
  const done = run(ready(), { type: "undoing" }, { type: "confirmed" }, { type: "ran", answer: { ok: true, result: null } });
  expect(cardOf(done).undo).toBe("ready");
  const undid = (ok: boolean, key = "k-1"): ComposerEvent => ({ type: "undid", key, ok });
  expect(run(done, undid(true))).toBe(done);
  const failed = run(done, { type: "undoing" }, undid(true, "k-2"), undid(false));
  expect(cardOf(failed).undo).toBe("failed");
  const undone = run(failed, { type: "undoing" }, undid(true));
  expect(cardOf(undone).undo).toBe("undone");
  expect(run(undone, { type: "undoing" })).toBe(undone);
});
