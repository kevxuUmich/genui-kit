import { initialMemory, type DecideMemory } from "../decide";
import type { JsonObject, JsonValue } from "../json";
import type { Reason } from "../policy";
import type { Account, ContextAnswer, FillLine, RunAnswer, StepName } from "../protocol";
import type { Candidate, Decision, Source } from "../types";

export type Choice = { field: string; query: string; candidates: Candidate[]; chosen: Candidate | null; text: string };
export type RunErrorCode = "did_not_run" | "may_have_run";
export type Stage = "shown" | "open" | "running" | "done" | "failed";
export type Fill = { text: string; status: "filling" | "done" | "cut" | "stale"; set: string[]; steps: { step: StepName; ms: number }[] };
export type Card = {
  action: string;
  key: string | null;
  text: string | null;
  fields: JsonObject;
  mine: string[];
  picks: Choice[];
  fill: Fill | null;
  asked: { query: JsonValue | null } | null;
  context: JsonValue | undefined;
  account: Account | null;
  stage: Stage;
  result: JsonValue | null;
  error: string | null;
  errorCode: RunErrorCode | null;
  chosenBy: "person" | "app";
  offer: string | null;
  alone: boolean;
  refused: Reason[] | null;
  undo: "none" | "ready" | "undoing" | "undone" | "failed";
};
export type ComposerState = {
  text: string;
  decision: Decision | null;
  last: Decision | null;
  memory: DecideMemory;
  local: Source | null;
  modelText: string | null;
  decidedText: string | null;
  card: Card | null;
  shelf: Record<string, Card>;
  dismissed: boolean;
};
export type ComposerEvent =
  | { type: "typed"; text: string }
  | { type: "decided"; text: string; decision: Decision }
  | { type: "forced"; action: string; key?: string }
  | { type: "promoted" }
  | { type: "opened"; key: string; alone?: string | undefined }
  | { type: "fillStarted"; text: string; action: string }
  | { type: "fillLine"; text: string; action: string; line: FillLine }
  | { type: "fillCut"; text: string; action: string }
  | { type: "contextAsked"; query: JsonValue | null }
  | { type: "contextAnswered"; query: JsonValue | null; answer: ContextAnswer }
  | { type: "contextFailed"; query: JsonValue | null }
  | { type: "set"; patch: JsonObject }
  | { type: "picked"; field: string; candidate: Candidate; query?: string | undefined }
  | { type: "confirmed" }
  | { type: "ran"; answer: RunAnswer; mayHaveRun?: boolean }
  | { type: "undoing" }
  | { type: "undid"; key: string; ok: boolean }
  | { type: "sent" }
  | { type: "dismissed" };

export const initialComposer: ComposerState = {
  text: "",
  decision: null,
  last: null,
  memory: initialMemory,
  local: null,
  modelText: null,
  decidedText: null,
  card: null,
  shelf: {},
  dismissed: false,
};
