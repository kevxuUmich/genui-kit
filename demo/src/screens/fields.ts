import { isJsonObject, type GenuiConfig, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";
import config from "../genui.config";

export const ACTIONS: GenuiConfig["actions"] = config.actions;

export const labelOf = (action: string): string => ACTIONS[action]?.label ?? action;
export const fieldLabel = (action: string, field: string): string => ACTIONS[action]?.fields[field]?.label ?? field;
export const toolOf = (action: string): string => ACTIONS[action]?.tool ?? action;

export function schemaOf(action: string): JsonObject {
  const fields = ACTIONS[action]?.fields ?? {};
  return { type: "object", properties: Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, { title: field.label }])) };
}

export function display(value: JsonValue | undefined): string {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(display).filter(Boolean).join(", ");
  if (!isJsonObject(value)) return String(value);
  if (typeof value.label === "string") return value.label;
  if (typeof value.dateTime === "string") return value.dateTime.replace("T", " ");
  return JSON.stringify(value);
}

export const shown = (fields: JsonObject): JsonObject =>
  Object.fromEntries(Object.entries(fields).flatMap(([name, value]) => (display(value) ? [[name, display(value)]] : [])));

export const defined = (patch: Partial<JsonObject>): JsonObject =>
  Object.fromEntries(Object.entries(patch).filter((entry): entry is [string, JsonValue] => entry[1] !== undefined));

export function summary(action: string, fields: JsonObject): string {
  const values = shown(fields);
  return Object.keys(ACTIONS[action]?.fields ?? {})
    .flatMap((name) => (Object.hasOwn(values, name) ? [`${fieldLabel(action, name)}: ${display(values[name])}`] : []))
    .join(" · ");
}
