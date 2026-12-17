import { canonicalJson, isJsonObject, type JsonObject, type JsonValue } from "./json";

export type PreviewRow = { name: string; label: string; value: JsonValue; before?: JsonValue };
export type Change = { field: string; before: JsonValue; after: JsonValue };

const same = (a: JsonValue | undefined, b: JsonValue | undefined) => canonicalJson(a ?? null) === canonicalJson(b ?? null);

function labelOf(property: JsonValue | undefined, name: string): string {
  if (!isJsonObject(property)) return name;
  const { title, description } = property;
  if (typeof title === "string") return title;
  return typeof description === "string" ? description : name;
}

export function fieldsFromSchema(schema: JsonObject, args: JsonObject, before?: JsonObject): PreviewRow[] {
  const properties = isJsonObject(schema.properties) ? schema.properties : {};
  const named = Object.keys(properties).filter((name) => Object.hasOwn(args, name));
  const unnamed = Object.keys(args).filter((name) => !Object.hasOwn(properties, name));
  return [...named, ...unnamed].map((name) => {
    const value = args[name] ?? null;
    const row: PreviewRow = { name, label: labelOf(properties[name], name), value };
    if (before && !same(before[name], value)) row.before = before[name] ?? null;
    return row;
  });
}

export function changesBetween(before: JsonObject, after: JsonObject): Change[] {
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return fields
    .filter((field) => !same(before[field], after[field]))
    .map((field) => ({ field, before: before[field] ?? null, after: after[field] ?? null }));
}
