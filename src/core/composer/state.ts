import { initialMemory, type DecideMemory } from "../decide";
import type { JsonObject, JsonValue } from "../json";
import type { Account, ContextAnswer, FillLine, RunAnswer, StepName } from "../protocol";
import type { Candidate, Decision, Source } from "../types";

export type Stage = "shown" | "open" | "running" | "done" | "failed";
export type Fill = { text: string; status: "filling" | "done" | "cut"; set: string[]; steps: { step: StepName; ms: number }[] };
export type Card = {
  action: string;
  key: string | null;
  fields: JsonObject;
  mine: string[];
  picks: Record<string, Candidate[]>;
  fill: Fill | null;
  asked: { query: JsonValue | null } | null;
  context: JsonValue | undefined;
  account: Account | null;
  stage: Stage;
  result: JsonValue | null;
  error: string | null;
  chosenBy: "person" | "app";
  offer: string | null;
};
export type ComposerState = {
  text: string;
  decision: Decision | null;
  memory: DecideMemory;
  local: Source | null;
  heldModel: boolean;
  card: Card | null;
  shelf: Record<string, Card>;
  dismissed: boolean;
};
export type ComposerEvent =
  | { type: "typed"; text: string }
  | { type: "decided"; text: string; decision: Decision }
  | { type: "forced"; action: string }
  | { type: "promoted" }
  | { type: "opened"; key: string }
  | { type: "fillStarted"; text: string; action: string }
  | { type: "fillLine"; text: string; action: string; line: FillLine }
  | { type: "fillCut"; text: string; action: string }
  | { type: "contextAsked"; query: JsonValue | null }
  | { type: "contextAnswered"; query: JsonValue | null; answer: ContextAnswer }
  | { type: "contextFailed"; query: JsonValue | null }
  | { type: "set"; patch: JsonObject }
  | { type: "picked"; field: string; candidate: Candidate }
  | { type: "confirmed" }
  | { type: "ran"; answer: RunAnswer }
  | { type: "sent" }
  | { type: "dismissed" };

export const initialComposer: ComposerState = {
  text: "",
  decision: null,
  memory: initialMemory,
  local: null,
  heldModel: false,
  card: null,
  shelf: {},
  dismissed: false,
};
