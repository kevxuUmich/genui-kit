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
