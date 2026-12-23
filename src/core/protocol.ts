import type { JsonObject, JsonValue } from "./json";
import type { Candidate, Source } from "./types";
import type { Part, View } from "./view";

export type Op = "decide" | "fill" | "context" | "run" | "observe" | "generate";
export type DecideRequest = { op: "decide"; text: string; timeZone: string };
export type FillRequest = { op: "fill"; text: string; action: string; timeZone: string };
export type ContextRequest = { op: "context"; action: string; query: JsonValue | null; timeZone: string };
export type RunRequest = { op: "run"; action: string; fields: JsonObject; key: string; text: string; timeZone: string; checkOnly?: true | undefined };
export type ObserveEvent = {
  messageId: string;
  action: string;
  probabilities: Record<string, number>;
  source: Source;
  model: string | null;
  outcome: "sent" | "left";
};
export type ObserveRequest = { op: "observe"; event: ObserveEvent; timeZone: string };
export type GenerateRequest = { op: "generate"; text: string; previous?: View | undefined; timeZone: string };
export type ViewLine = { title: string } | { part: Part } | { lead: string } | { end: "done" | "none" | "cut" };
export type RouteRequest = DecideRequest | FillRequest | ContextRequest | RunRequest | ObserveRequest | GenerateRequest;
export type Account = { id: string; label: string };
export type ContextAnswer = { context: JsonValue | null; account: Account | null };
export type StepName = "parse" | "entities" | "lookup" | "texts";
export type FillLine =
  | { step: "parse"; fields: JsonObject; ms: number }
  | { step: "entities"; queries: Record<string, string[]>; ms: number }
  | { step: "lookup"; field: string; query: string; value?: Candidate; candidates?: Candidate[]; miss?: true; ms: number }
  | { step: "texts"; fields: JsonObject; ms: number }
  | { step: "end"; complete: boolean; missing: string[]; picks: string[] };
export const uncertainRun = Object.freeze({ ok: false, error: "The action may have run. Check before you try again.", mayHaveRun: true } as const);
export const uncertainStatus = (status: number) => status === 408 || status >= 500;
export type RunAnswer = { ok: true; result: JsonValue } | { ok: false; error: string; mayHaveRun?: boolean | undefined };
export type RouteError = {
  error: "limit" | "cap" | "unauthorized" | "forbidden" | "bad_request" | "too_large" | "unsupported" | "key_conflict" | "server";
};
