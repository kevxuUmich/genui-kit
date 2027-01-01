import * as z from "zod";
import { checkView, validField, type ActionSpec, type DrawnItems, type GenuiConfig, type JsonObject, type JsonValue, type RouteRequest, type View } from "../core";
import { isRequired } from "../core/fields";

export const jsonValue: z.ZodType<JsonValue> = z.json();
export const candidate = z.strictObject({ id: z.string(), label: z.string(), detail: z.string(), value: jsonValue });

export function fieldsSchema(action: ActionSpec): z.ZodType<JsonObject> {
  const specs = Object.entries(action.fields);
  return z.record(z.string(), jsonValue).check((ctx) => {
    for (const name of Object.keys(ctx.value)) {
      if (!Object.hasOwn(action.fields, name)) ctx.issues.push({ code: "custom", message: `Unknown field "${name}".`, input: ctx.value, path: [name] });
    }
    for (const [name, spec] of specs) {
      const value = ctx.value[name];
      if (value === undefined) {
        if (isRequired(spec, ctx.value)) ctx.issues.push({ code: "custom", message: `Field "${name}" is required.`, input: ctx.value, path: [name] });
        continue;
      }
      if (!validField(spec, value, ctx.value)) {
        ctx.issues.push({ code: "custom", message: `Field "${name}" is not a ${spec.kind} value.`, input: value, path: [name] });
      }
    }
  });
}

const view = z.unknown().transform((value, ctx): View => {
  const checked = checkView(value);
  if (checked) return checked;
  ctx.issues.push({ code: "custom", message: "Not a view.", input: value });
  return z.NEVER;
});

const validTimeZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const timeZone = z.string().max(64).refine(validTimeZone);
export const runKey = z.string().min(8).max(64);

const party = z.strictObject({ id: z.string(), label: z.string() });
const allowance = z.strictObject({
  action: z.string(),
  to: z.array(party),
  item: party.nullable(),
  money: z.strictObject({ currency: z.string(), each: z.number(), total: z.number() }).nullable(),
  times: z.number(),
  days: z.number(),
});

const items: z.ZodType<DrawnItems> = z.lazy(() => z.record(z.string(), z.strictObject({ label: z.string(), values: z.array(z.string()).optional(), items: items.optional() })));
const drawnField = z.strictObject({
  label: z.string(),
  kind: z.enum(["text", "number", "date", "time", "choice", "list", "image", "fact"]),
  stays: z.boolean(),
  choices: z.array(z.strictObject({ id: z.string(), label: z.string(), detail: z.string() })).optional(),
  items: items.optional(),
});
const drawn = z.strictObject({ name: z.string().min(1).max(200), app: z.string().max(200).nullable(), does: z.string().max(600), fields: z.record(z.string(), drawnField) });
const color = z.string().regex(/^#[0-9a-f]{6}$/u);
const piece = z.strictObject({ name: z.string().min(1).max(200), label: z.string().max(200), items });
const look = z.strictObject({ dark: z.boolean(), ground: color, text: color, quiet: color, line: color, accent: color });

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
    z.strictObject({ op: z.literal("run"), action, fields: z.record(z.string(), jsonValue), key: runKey, text, timeZone, checkOnly: z.literal(true).optional(), auto: z.literal(true).optional() }),
    z.strictObject({ op: z.literal("observe"), event, timeZone }),
    z.strictObject({ op: z.literal("generate"), text, previous: view.optional(), timeZone }),
    z.strictObject({ op: z.literal("design"), tool: drawn, timeZone, checkOnly: z.literal(true).optional() }),
    z.strictObject({ op: z.literal("draw"), tool: drawn.pick({ name: true, app: true }), piece, look, timeZone }),
    z.strictObject({ op: z.literal("allowances"), timeZone }),
    z.strictObject({ op: z.literal("grant"), allowance, timeZone }),
    z.strictObject({ op: z.literal("revoke"), id: z.string().min(1).max(200), timeZone }),
    z.strictObject({ op: z.literal("undo"), action, key: runKey, timeZone }),
  ]);
}
