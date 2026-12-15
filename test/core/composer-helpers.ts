import { initialComposer, reduce, type Candidate, type ComposerEvent, type ComposerState, type Decision, type FillLine, type GenuiConfig, type JsonObject, type Source } from "../../src/core";
import { config } from "../fixtures/config";

export type Step = ComposerEvent | ((state: ComposerState) => ComposerEvent[]);
export const TEXT = "email dana the q3 deck";

export function runWith(cfg: GenuiConfig, state: ComposerState, ...steps: Step[]): ComposerState {
  return steps.reduce<ComposerState>(
    (current, step) => (typeof step === "function" ? step(current) : [step]).reduce((s, event) => reduce(s, event, cfg), current),
    state,
  );
}
export const run = (state: ComposerState, ...steps: Step[]) => runWith(config, state, ...steps);

export function cardOf(state: ComposerState) {
  if (!state.card) throw new Error("no card is showing");
  return state.card;
}

const labels = [...Object.keys(config.actions), "none"];
export function answer(action: string, p: number, source: Source = "model"): Decision {
  const others = labels.filter((label) => label !== action);
  const probabilities = Object.fromEntries([[action, p], ...others.map((label) => [label, (1 - p) / others.length] as const)]);
  return { action, probabilities, source, model: source === "model" ? "jev-1" : source === "offline" ? "offline" : null };
}
export const sure = (action: string, p = 0.9) => answer(action, p);
export function local(action: string, source: "user" | "pin"): Decision {
  return { action, probabilities: Object.fromEntries(labels.map((label) => [label, label === action ? 1 : 0])), source, model: null };
}

export const typed = (text: string): ComposerEvent => ({ type: "typed", text });
export const decided = (decision: Decision): Step => (s) => [{ type: "decided", text: s.text, decision }];
export const opened = (key: string): ComposerEvent => ({ type: "opened", key });
export const forced = (action: string): ComposerEvent => ({ type: "forced", action });
export const set = (patch: JsonObject): ComposerEvent => ({ type: "set", patch });
export const picked = (field: string, candidate: Candidate): ComposerEvent => ({ type: "picked", field, candidate });
export const startFill = (): Step => (s) => [{ type: "fillStarted", text: s.text, action: cardOf(s).action }];
export const line = (fill: FillLine): Step => (s) => [{ type: "fillLine", text: s.text, action: cardOf(s).action, line: fill }];
export const refill = (...fills: FillLine[]): Step => (s) => [
  { type: "fillStarted", text: s.text, action: cardOf(s).action },
  ...fills.map((fill): ComposerEvent => ({ type: "fillLine", text: s.text, action: cardOf(s).action, line: fill })),
];
export const end = (picks: string[] = []): FillLine => ({ step: "end", complete: false, missing: [], picks });
export const cut = (): Step => (s) => [{ type: "fillCut", text: s.text, action: cardOf(s).action }];

export const cand = (id: string, label: string): Candidate => ({ id, label, detail: `${id}@company.example`, value: `${id}@company.example` });
export const danaLee = cand("dana.lee", "Dana Lee");
export const danaOrtiz = cand("dana.ortiz", "Dana Ortiz");
export const zed = cand("zed", "Zed Park");
export const q3Deck = cand("q3-deck", "Q3 deck.pdf");

export const committedTo = (action: string, text = TEXT) => run(initialComposer, typed(text), decided(sure(action)));
export const ghostOf = (action: string, p: number) => run(initialComposer, typed(TEXT), decided(answer(action, p)));
export const openCard = (action: string) => run(committedTo(action), opened("k-1"), startFill());
