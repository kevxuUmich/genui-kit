import * as z from "zod";
import { normalise, type GenuiConfig } from "../core";
import { ConfigError } from "./errors";

type ValidationBindings = {
  classify?: { maxOptions: number };
  lookup?: Record<string, unknown>;
  context?: Record<string, unknown>;
  effects?: Record<string, unknown>;
  undo?: Record<string, unknown>;
};

const fn = z.custom<(...args: never[]) => unknown>((value) => typeof value === "function");
const probability = z.number().min(0).max(1);
const thresholds = z
  .strictObject({
    inputBelow: probability,
    commitAt: probability,
    chooseGap: probability,
    chooseFloor: probability,
    challengerOverride: probability,
    challengerWins: z.number().int().min(1),
    dropBelow: probability,
    forcedChangeRatio: probability,
  })
  .partial();
const field = z.strictObject({
  label: z.string(),
  kind: z.enum(["parsed", "entity", "text"]),
  lookup: z.string().optional(),
  many: z.boolean().optional(),
  required: z.union([z.boolean(), fn]).optional(),
});
const action = z.strictObject({
  label: z.string(),
  criterion: z.string().min(1),
  examples: z.array(z.string()),
  pins: z.array(z.string()).optional(),
  tool: z.string().optional(),
  fields: z.record(z.string(), field),
  parse: fn.optional(),
  draft: fn.optional(),
  contextQuery: fn.optional(),
  commitAt: probability.optional(),
  effects: fn.optional(),
  undo: z.enum(["binding", "not_needed"]).optional(),
  alwaysAsk: z.boolean().optional(),
});
const shape = z.strictObject({
  question: z.string().min(1),
  none: z.string().min(1),
  actions: z.record(z.string(), action),
  thresholds: z
    .strictObject({ model: thresholds.optional(), offline: thresholds.optional(), models: z.record(z.string(), thresholds).optional() })
    .optional(),
});

function claims(entries: [string, string][], say: (value: string, first: string, second: string) => string): string[] {
  const owners = new Map<string, string>();
  const problems: string[] = [];
  for (const [value, id] of entries) {
    const first = owners.get(value);
    if (first === undefined) owners.set(value, id);
    else if (first !== id) problems.push(say(value, first, id));
  }
  return problems;
}

function ownRules(config: GenuiConfig): string[] {
  const actions = Object.entries(config.actions);
  const pinText = new Map(actions.flatMap(([, spec]) => (spec.pins ?? []).map((pin): [string, string] => [normalise(pin), pin])));
  return [
    ...claims(actions.map(([id, spec]) => [normalise(spec.criterion), id]), (_v, a, b) => `Actions "${a}" and "${b}" have the same criterion.`),
    ...claims(
      actions.flatMap(([id, spec]) => (spec.pins ?? []).map((pin): [string, string] => [normalise(pin), id])),
      (pin, a, b) => `Pin "${pinText.get(pin) ?? pin}" is claimed by "${a}" and "${b}".`,
    ),
    ...claims(
      actions.flatMap(([id, spec]): [string, string][] => (spec.tool === undefined ? [] : [[spec.tool, id]])),
      (tool, a, b) => `Tool "${tool}" is claimed by "${a}" and "${b}".`,
    ),
    ...actions.filter(([, spec]) => spec.undo === "binding" && !spec.effects).map(([id]) => `"${id}" has an undo and no effects, so it always asks.`),
    ...(Object.hasOwn(config.actions, "none") ? ['No action can be named "none".'] : []),
  ];
}

function bindingRules(config: GenuiConfig, bindings: ValidationBindings): string[] {
  const problems: string[] = [];
  const count = Object.keys(config.actions).length;
  const max = bindings.classify?.maxOptions;
  if (max !== undefined && count + 1 > max) {
    problems.push(`There are ${String(count)} actions; the decision model takes ${String(max)} options, one of them "none".`);
  }
  for (const [id, spec] of Object.entries(config.actions)) {
    for (const [name, f] of Object.entries(spec.fields)) {
      if (f.kind === "entity" && f.lookup !== undefined && !Object.hasOwn(bindings.lookup ?? {}, f.lookup)) {
        problems.push(`Field "${name}" of "${id}" looks up "${f.lookup}", which has no lookup binding.`);
      }
    }
    if (spec.undo === "binding" && !Object.hasOwn(bindings.undo ?? {}, id)) problems.push(`"${id}" says undo: "binding" and has no undo binding.`);
    if (spec.contextQuery && !Object.hasOwn(bindings.context ?? {}, id)) problems.push(`"${id}" has a contextQuery and no context binding.`);
  }
  return [...problems, ...boundRules(config, bindings)];
}

function boundRules(config: GenuiConfig, bindings: ValidationBindings): string[] {
  const unknown = (kind: "effects" | "undo") =>
    Object.keys(bindings[kind] ?? {}).filter((id) => !Object.hasOwn(config.actions, id)).map((id) => `The ${kind} binding "${id}" names no action.`);
  const undescribed = Object.keys(bindings.effects ?? {}).filter((id) => Object.hasOwn(config.actions, id) && !config.actions[id]?.effects);
  return [...unknown("effects"), ...unknown("undo"), ...undescribed.map((id) => `"${id}" has an effects binding and no effects in the config.`)];
}

export function validateConfig(config: GenuiConfig, bindings?: ValidationBindings): void {
  const parsed = shape.safeParse(config);
  if (!parsed.success) throw new ConfigError(parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
  const problems = [...ownRules(config), ...(bindings ? bindingRules(config, bindings) : [])];
  if (problems.length > 0) throw new ConfigError(problems);
}
