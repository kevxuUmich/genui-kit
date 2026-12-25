import type { Account, Allowance, AllowanceStatus, Candidate, Effects, JsonObject, JsonValue, ObserveEvent, Op, Use, View } from "../core";

export type Identity = { org: string; user: string };
export type Ctx = {
  request: Request;
  signal: AbortSignal;
  org: string;
  user: string;
  timeZone: string;
  now: Date;
  key: string;
  setHeader(name: string, value: string): void;
};
export type ClassifyInput = { question: string; none: string; options: { name: string; definition: string }[]; text: string };
export type ClassifyAnswer = { probabilities: Record<string, number>; model: string; confidence?: number };
export type Classifier = { maxOptions: number; classify(input: ClassifyInput, ctx: Ctx): Promise<ClassifyAnswer | null> };
export type WriterInput = {
  text: string;
  action: { id: string; label: string };
  fields: { name: string; label: string }[];
  choice?: { field: string; options: string[]; now: string; timeZone: string };
};
export type Writer = {
  entities(input: WriterInput, ctx: Ctx): Promise<Record<string, string[]> | null>;
  texts(input: WriterInput, ctx: Ctx): Promise<Record<string, string> | null>;
};
export type GenerateInput = { text: string; previous: View | null };
export type GenerateChunk = { title: string } | { part: unknown } | { lead: string };
export type Generator = (input: GenerateInput, ctx: Ctx) => AsyncIterable<GenerateChunk>;
export type Reconciliation = { status: "succeeded"; result: JsonValue } | { status: "not_run" } | { status: "unknown" };
export type RecordEntry = { action: string; text: string; fields: JsonObject; result: JsonValue; at: string };
export type RunLogLine = { org: string; user: string; action: string; account: string | null; key: string; ok: boolean };
export type AllowanceStore = {
  list(ctx: Ctx): Promise<AllowanceStatus[]>;
  save(allowance: Allowance, ctx: Ctx): Promise<void>;
  remove(id: string, ctx: Ctx): Promise<void>;
  reserve(use: Use, ctx: Ctx): Promise<"held" | "total" | "times" | "gone">;
  release(key: string, ctx: Ctx): Promise<void>;
};
export type Bindings = {
  identify(request: Request): Identity | null | Promise<Identity | null>;
  origins: string[] | ((origin: string | null) => boolean);
  maxText?: number;
  now?: () => Date;
  classify?: Classifier;
  write?: Writer;
  generate?: Generator;
  lookup?: Record<string, (query: string, ctx: Ctx) => Promise<Candidate[]>>;
  context?: Record<string, (query: JsonValue, ctx: Ctx) => Promise<JsonValue>>;
  run: Record<string, (fields: JsonObject, ctx: Ctx) => Promise<JsonValue>>;
  reconcile?: Record<string, (fields: JsonObject, ctx: Ctx) => Promise<Reconciliation>>;
  effects?: Record<string, (fields: JsonObject, ctx: Ctx) => Promise<Effects>>;
  undo?: Record<string, (key: string, ctx: Ctx) => Promise<void>>;
  allowances?: AllowanceStore;
  record?(entry: RecordEntry, ctx: Ctx): Promise<void>;
  account?(action: string, ctx: Ctx): Promise<Account | null>;
  allowed?(action: string, ctx: Ctx): Promise<boolean>;
  rateLimit?(op: Op, ctx: Ctx): Promise<Response | null>;
  observe?(event: ObserveEvent, ctx: Ctx): Promise<void>;
  log?(line: RunLogLine): void;
};
