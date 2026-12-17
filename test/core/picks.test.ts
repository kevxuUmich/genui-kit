import { expect, test } from "vitest";
import { canConfirm, type Candidate, type ComposerState, type FillLine } from "../../src/core";
import { cardView } from "../../src/react/card-view";
import { config } from "../fixtures/config";
import { cand, cardOf, danaLee, danaOrtiz, end, line, openCard, picked, refill, run, set, typed } from "./composer-helpers";

const sam = cand("sam.rivera", "Sam Rivera");
const mayaChen = cand("maya.chen", "Maya Chen");
const mayaLin = cand("maya.lin", "Maya Lin");
const ask = (query: string, candidates: Candidate[]): FillLine => ({ step: "lookup", field: "to", query, candidates, ms: 3 });
const found = (query: string, value: Candidate): FillLine => ({ step: "lookup", field: "to", query, value, ms: 3 });
const open = (s: ComposerState) => cardView(cardOf(s), config, () => undefined).picks;

test("two names that each match several people wait for a pick each, and both land", () => {
  let s = run(openCard("send_email"), line(ask("dana", [danaLee, danaOrtiz])), line(ask("maya", [mayaChen, mayaLin])), line(end(["to"])));
  expect(open(s)).toEqual([
    { field: "to", query: "dana", candidates: [danaLee, danaOrtiz] },
    { field: "to", query: "maya", candidates: [mayaChen, mayaLin] },
  ]);
  s = run(s, picked("to", danaLee), picked("to", mayaLin), set({ subject: "Q3", body: "Here it is." }));
  expect(cardOf(s).fields["to"]).toEqual([danaLee, mayaLin]);
  expect(open(s)).toEqual([]);
  expect(canConfirm(cardOf(s), config)).toBe(true);
});

test("a pick made while the fill runs keeps its name when a later lookup fills the same field", () => {
  const s = run(openCard("send_email"), line(ask("dana", [danaLee, danaOrtiz])), picked("to", danaLee), line(found("sam", sam)), line(end([])));
  expect(cardOf(s).fields["to"]).toEqual([danaLee, sam]);
});

test("a refill remembers a pick for a name still in the text and drops a name no longer in it", () => {
  let s = run(openCard("send_email"), line(ask("dana", [danaLee, danaOrtiz])), line(found("sam", sam)), line(end(["to"])), picked("to", danaLee));
  s = run(s, typed("email dana and sam the q4 deck"), refill(ask("dana", [danaLee, danaOrtiz]), found("sam", sam), end([])));
  expect([cardOf(s).fields["to"], open(s)]).toEqual([[danaLee, sam], []]);
  s = run(s, typed("email sam the q4 deck"), refill(found("sam", sam), end([])));
  expect(cardOf(s).fields["to"]).toEqual([sam]);
});

test("a shared candidate needs the exact question and cannot answer another on replay", () => {
  const s = run(openCard("send_email"), line(ask("Dana", [danaLee, danaOrtiz])), line(ask("Lee", [danaLee, sam])), line(end(["to"])));
  const choose = { type: "picked" as const, field: "to", candidate: danaLee, query: "Lee" };
  expect(cardOf(run(s, picked("to", danaLee)))).toEqual(cardOf(s));
  expect(cardOf(run(s, { ...choose, query: "a stale name" }))).toEqual(cardOf(s));
  const selected = run(s, choose, choose);
  expect(open(selected)).toEqual([{ field: "to", query: "Dana", candidates: [danaLee, danaOrtiz] }]);
  expect(cardOf(selected).fields["to"]).toEqual([danaLee]);
  expect(cardOf(run(selected, picked("to", danaOrtiz))).fields["to"]).toEqual([danaLee, danaOrtiz]);
});

test("a choice uses the supplied options and never takes a value from a forged or obsolete button", () => {
  const file = { step: "lookup" as const, field: "attachment", query: "draft", candidates: [sam, mayaChen], ms: 1 };
  const s = run(openCard("send_email"), line(file), line(ask("dana", [danaLee, danaOrtiz])));
  for (const name of ["to", "attachment", "subject", "missing"]) {
    expect(cardOf(run(s, picked(name, mayaLin)))).toEqual(cardOf(s));
  }
  expect(cardOf(run(s, picked("to", sam)))).toEqual(cardOf(s));
  const selected = run(s, picked("attachment", { ...mayaChen, value: "altered" }), picked("attachment", sam));
  expect(cardOf(selected).fields["attachment"]).toEqual(mayaChen);
  expect(open(selected)).toEqual([{ field: "to", query: "dana", candidates: [danaLee, danaOrtiz] }]);
});

test("a second match keeps Confirm blocked even with an otherwise valid recipient list", () => {
  const s = run(openCard("send_email"), line(found("sam", sam)), line(ask("dana", [danaLee, danaOrtiz])), set({ subject: "Q3", body: "Hi" }));
  expect(cardOf(s).fields["to"]).toEqual([sam]);
  expect(canConfirm(cardOf(s), config)).toBe(false);
  expect(canConfirm(cardOf(run(s, picked("to", danaLee))), config)).toBe(true);
});

test("a remembered name follows its id across case, spacing and ranking changes, never to another field or name", () => {
  const previous = run(openCard("send_email"), line(ask(" Dana ", [danaLee, danaOrtiz])), picked("to", danaOrtiz), line(end()));
  const fresh = { ...danaOrtiz, detail: "new address" };
  const again = run(previous, typed("email DANA soon"), refill(ask("DANA  ", [sam, fresh]), end()));
  expect(cardOf(again).fields["to"]).toEqual([fresh]);
  const other = run(again, typed("email D soon"), refill(ask("D", [sam, fresh]), end(["to"])));
  expect(open(other)).toEqual([{ field: "to", query: "D", candidates: [sam, fresh] }]);
  const moved = run(previous, refill({ step: "lookup", field: "attachment", query: "Dana", candidates: [fresh, sam], ms: 1 }, end(["attachment"])));
  expect(open(moved)).toEqual([{ field: "attachment", query: "Dana", candidates: [fresh, sam] }]);
  expect(cardOf(moved).fields["attachment"]).toBeNull();
});

test("if a remembered id disappears a new question replaces only that field and name", () => {
  const previous = run(openCard("send_email"), line(ask("dana", [danaLee, danaOrtiz])), picked("to", danaLee));
  const file = { step: "lookup" as const, field: "attachment", query: "dana", candidates: [sam, mayaLin], ms: 1 };
  const s = run(previous, typed("email dana and maya"), refill(file, ask("maya", [mayaChen, mayaLin]), ask("DANA", [danaOrtiz, sam]), end(["attachment", "to"])));
  expect(cardOf(s).picks.map(({ field, query, chosen }) => [field, query, chosen])).toEqual([
    ["attachment", "dana", null], ["to", "maya", null], ["to", "DANA", null],
  ]);
  const edited = run(s, set({ to: [sam] }));
  expect(open(edited)).toEqual([{ field: "attachment", query: "dana", candidates: file.candidates }]);
  expect(cardOf(edited).fields["to"]).toEqual([sam]);
  const revised = run(edited, typed("email sam"), refill(ask("sam", [sam, danaLee]), end(["to"])));
  expect(cardOf(revised).picks).toEqual([]);
  expect(cardOf(revised).fields).toEqual({ to: [sam] });
});

test("editing invalidates unanswered questions and a completed stream retires closed ones", () => {
  const s = run(openCard("send_email"), line(ask("dana", [danaLee, danaOrtiz])), line(ask("maya", [mayaChen, mayaLin])), picked("to", danaOrtiz));
  const changed = run(s, typed("email dana now"));
  expect(cardOf(changed).picks.map(({ chosen }) => chosen)).toEqual([danaOrtiz]);
  expect(cardOf(changed).fill).toMatchObject({ status: "stale", set: [] });
  const finished = run(s, line(end()));
  expect(cardOf(finished).picks.map(({ chosen }) => chosen)).toEqual([danaOrtiz]);
  expect(cardOf(finished).fill?.status).toBe("done");
});

test("a lookup miss, unknown field or non-entity field cannot create a value or a question", () => {
  const openState = openCard("send_email");
  const s = run(openState, line({ step: "lookup", field: "to", query: "Nobody", miss: true, ms: 2 }),
    line({ step: "lookup", field: "subject", query: "Dana", candidates: [danaLee, danaOrtiz], ms: 1 }),
    line({ step: "lookup", field: "body", query: "Sam", value: sam, ms: 1 }),
    line({ step: "lookup", field: "unknown", query: "dana", candidates: [danaLee, danaOrtiz], ms: 3 }));
  expect(cardOf(s).fields).toEqual({});
  expect(open(s)).toEqual([]);
});

test("a lookup after an empty parsed value starts a new recipient list", () => {
  const empty = run(openCard("send_email"), line({ step: "parse", fields: { to: null }, ms: 1 }));
  expect(cardOf(run(empty, line(found("sam", sam)))).fields["to"]).toEqual([sam]);
  const question = run(empty, line(ask("dana", [danaLee, danaOrtiz])));
  expect(cardOf(question).fields["to"]).toEqual([]);
  expect(cardOf(run(question, picked("to", danaOrtiz))).fields["to"]).toEqual([danaOrtiz]);
});
