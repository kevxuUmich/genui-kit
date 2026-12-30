import type { JsonObject, JsonValue } from "./json";
import type { Effects } from "./policy";

export type FieldKind = "parsed" | "entity" | "text";
export type FieldSpec = { label: string; kind: FieldKind; lookup?: string; many?: boolean; required?: boolean | ((fields: JsonObject) => boolean) };
export type Candidate = { id: string; label: string; detail: string; value: JsonValue };
export type ParseContext = { now: Date; timeZone: string; locale: string };
export type Draft = {
  fields: JsonObject;
  choice?: { field: string; options: Record<string, JsonObject> };
};
export type ActionSpec = {
  label: string;
  criterion: string;
  examples: string[];
  pins?: string[];
  tool?: string;
  fields: Record<string, FieldSpec>;
  parse?: (text: string, ctx: ParseContext) => JsonObject;
  draft?: (text: string, ctx: ParseContext) => Draft;
  contextQuery?: (fields: JsonObject) => JsonValue | null;
  commitAt?: number;
  effects?: (fields: JsonObject) => Effects;
  undo?: "binding" | "not_needed";
  alwaysAsk?: boolean;
};
export type Thresholds = {
  inputBelow: number;
  commitAt: number;
  chooseGap: number;
  chooseFloor: number;
  challengerOverride: number;
  challengerWins: number;
  dropBelow: number;
  forcedChangeRatio: number;
};
export type GenuiConfig = {
  question: string;
  none: string;
  actions: Record<string, ActionSpec>;
  thresholds?: { model?: Partial<Thresholds>; offline?: Partial<Thresholds>; models?: Record<string, Partial<Thresholds>> };
};
export type Source = "user" | "pin" | "model" | "offline";
export type Decision = {
  action: string;
  probabilities: Record<string, number>;
  source: Source;
  model: string | null;
  confidence?: number;
};
type FieldValue<F extends FieldSpec> = F["kind"] extends "text"
  ? string
  : F["kind"] extends "entity"
    ? F["many"] extends true
      ? Candidate[]
      : Candidate
    : JsonValue;

export type FieldsOf<A extends ActionSpec> = {
  -readonly [K in keyof A["fields"]]?: FieldValue<A["fields"][K]> | (A["fields"][K]["required"] extends true ? never : null);
};
