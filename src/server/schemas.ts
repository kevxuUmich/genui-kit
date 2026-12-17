import * as z from "zod";
import type { ActionSpec, FieldSpec, GenuiConfig, JsonObject, JsonValue, RouteRequest } from "../core";

export const jsonValue: z.ZodType<JsonValue> = z.json();

export const candidate = z.strictObject({ id: z.string(), label: z.string(), detail: z.string(), value: jsonValue });

const filled = (value: JsonValue | undefined) =>
  value !== undefined && value !== null && !(typeof value === "string" && value.trim() === "") && !(Array.isArray(value) && value.length === 0);

function fieldSchema(spec: FieldSpec): z.ZodType<JsonValue> {
  if (spec.kind === "text") return z.string();
  if (spec.kind === "entity") return spec.many ? z.array(candidate).min(1) : candidate;
  return jsonValue;
}

export function fieldsSchema(action: ActionSpec): z.ZodType<JsonObject> {
  const specs = Object.entries(action.fields);
  return z.record(z.string(), jsonValue).check((ctx) => {
    for (const name of Object.keys(ctx.value)) {
      if (!Object.hasOwn(action.fields, name)) ctx.issues.push({ code: "custom", message: `Unknown field "${name}".`, input: ctx.value, path: [name] });
    }
    for (const [name, spec] of specs) {
      const value = ctx.value[name];
      if (value === undefined) {
        if (spec.required) ctx.issues.push({ code: "custom", message: `Field "${name}" is required.`, input: ctx.value, path: [name] });
        continue;
      }
      if (!fieldSchema(spec).safeParse(value).success || (spec.required && !filled(value))) {
        ctx.issues.push({ code: "custom", message: `Field "${name}" is not a ${spec.kind} value.`, input: value, path: [name] });
      }
    }
  });
}

const validTimeZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const timeZone = z.string().max(64).refine(validTimeZone);

export function requestSchema(config: GenuiConfig, maxText: number): z.ZodType<RouteRequest> {
  const text = z.string().min(1).max(maxText);
  const action = z.string().refine((id) => Object.hasOwn(config.actions, id));
  const decided = z.string().refine((id) => id === "none" || Object.hasOwn(config.actions, id));
  const event = z.strictObject({
    messageId: z.string().min(1).max(64),
    action: decided,
    probabilities: z.record(z.string(), z.number().min(0).max(1)),
    source: z.enum(["user", "pin", "model", "offline"]),
    model: z.string().max(200).nullable(),
    outcome: z.enum(["sent", "left"]),
  });
  return z.discriminatedUnion("op", [
    z.strictObject({ op: z.literal("decide"), text, timeZone }),
    z.strictObject({ op: z.literal("fill"), text, action, timeZone }),
    z.strictObject({ op: z.literal("context"), action, query: jsonValue, timeZone }),
    z.strictObject({ op: z.literal("run"), action, fields: z.record(z.string(), jsonValue), key: z.string().min(8).max(64), text, timeZone }),
    z.strictObject({ op: z.literal("observe"), event, timeZone }),
  ]);
}
