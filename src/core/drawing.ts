import { canonicalJson, isJsonObject, type JsonObject, type JsonValue } from "./json";
import type { Candidate } from "./types";

export type DrawnTool = { name: string; description: string; schema: JsonObject; app?: string; factsSchema?: JsonObject };
export type DrawnValues = { fields: JsonObject; facts?: JsonObject };
export type DrawnItems = { [key: string]: { label: string; values?: string[] | undefined; items?: DrawnItems | undefined } };
export type DrawnField = {
  label: string;
  kind: "text" | "number" | "date" | "time" | "choice" | "list" | "image" | "fact";
  stays: boolean;
  choices?: Pick<Candidate, "id" | "label" | "detail">[] | undefined;
  items?: DrawnItems | undefined;
};
export type DrawnSpec = { name: string; app: string | null; does: string; fields: Record<string, DrawnField> };

const MONEY = /\p{Sc}|\b(?:price|total|cost|fee|amount|charge)s?\b/iu;
export const IMAGE = /^data:image\/|^https:\/\/[^?#]+\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#]|$)/iu;
const DOES = 600;
const REFS = 6;
const DRAWN_WORDS = [
  "a", "add", "and", "at", "before", "book", "by", "change", "changes", "choose", "comment", "confirm", "conversation", "create", "date", "day", "description", "details",
  "for", "from", "in", "into", "item", "leave", "list", "message", "name", "new", "note", "of", "on", "options", "or", "overview", "payment", "people", "policy", "price",
  "reason", "request", "review", "select", "send", "settings", "sharing", "summary", "the", "time", "title", "to", "total", "trip", "type", "visibility", "when", "where", "who", "with", "write", "you", "your",
];

const listed = (value: JsonValue | undefined): JsonValue[] => (Array.isArray(value) ? value : []);
const text = (value: JsonValue | undefined): string => (typeof value === "string" ? value : "");
const nested = (value: JsonValue | undefined) => typeof value === "object" && value !== null;
export const wordsIn = (written: string): string[] => written.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];

export function shown(value: JsonValue | undefined): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(shown).filter((item) => item !== "").join(", ");
  return typeof value === "object" ? canonicalJson(value) : String(value);
}

export const idOf = (value: JsonValue) => (typeof value === "string" ? value : canonicalJson(value));

export function readable(name: string): string {
  const spaced = name.replace(/([\p{Ll}\p{N}])(?=\p{Lu})/gu, "$1 ").replace(/[_\-.\s]+/gu, " ").trim().toLowerCase();
  return spaced === "" ? name : spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

const named = (property: JsonValue | undefined, name: string) => (isJsonObject(property) && text(property["title"])) || readable(name);

function inlined(value: JsonValue, defs: JsonObject, depth = 0): JsonValue {
  if (Array.isArray(value)) return value.map((item) => inlined(item, defs, depth));
  if (!isJsonObject(value)) return value;
  const target = defs[/^#\/(?:\$defs|definitions)\/(.+)$/u.exec(text(value["$ref"]))?.[1] ?? ""];
  if (target !== undefined) return depth < REFS ? inlined({ ...(isJsonObject(target) ? target : {}), ...value, $ref: "" }, defs, depth + 1) : {};
  const own = Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, inlined(inner, defs, depth)]));
  const set = (key: "anyOf" | "oneOf" | "type") => listed(own[key]).filter((option) => option !== "null" && !(isJsonObject(option) && option["type"] === "null"));
  const [type, only] = [set("type")[0], [...set("anyOf"), ...set("oneOf")]];
  const [first] = only;
  if (type !== undefined) return { ...own, type };
  return only.length === 1 && isJsonObject(first) ? { ...first, ...Object.fromEntries(Object.entries(own).filter(([key]) => key !== "anyOf" && key !== "oneOf")) } : own;
}

export function propertiesOf(schema: JsonObject | undefined): JsonObject {
  const defs = [schema?.["$defs"], schema?.["definitions"]].find(isJsonObject) ?? {};
  const properties = inlined(schema?.["properties"] ?? {}, defs);
  return isJsonObject(properties) ? properties : {};
}

export function choicesOf(property: JsonValue | undefined): Candidate[] {
  if (!isJsonObject(property)) return [];
  if (property["type"] === "boolean") return [{ id: "true", label: "Yes", detail: "", value: true }, { id: "false", label: "No", detail: "", value: false }];
  const described = [...listed(property["oneOf"]), ...listed(property["anyOf"])];
  if (described.length > 0) {
    const choices = described.flatMap((option) => (isJsonObject(option) && option["const"] !== undefined ? [{ id: idOf(option["const"]), label: text(option["title"]) || readable(idOf(option["const"])), detail: text(option["description"]), value: option["const"] }] : []));
    return choices.length === described.length ? choices : [];
  }
  const values = listed(property["enum"]);
  return values.some(nested) ? [] : values.map((value) => ({ id: idOf(value), label: readable(idOf(value)), detail: "", value }));
}

function itemsOf(property: JsonValue | undefined, values: JsonValue[]): DrawnItems | undefined {
  const written = isJsonObject(property) && isJsonObject(property["properties"]) ? property["properties"] : {};
  const rows = values.filter(isJsonObject);
  const names = new Set([...Object.keys(written), ...rows.flatMap((row) => Object.keys(row))]);
  if (names.size === 0) return undefined;
  return Object.fromEntries(Array.from(names, (name) => {
    const spec = written[name];
    const inner = rows.flatMap((row) => (nested(row[name]) ? [row[name] ?? null] : []));
    const list = inner.length > 0 || (isJsonObject(spec) && ["array", "object"].includes(text(spec["type"])));
    const items = list ? itemsOf(rowSpec(spec), inner.flatMap(rowsOf)) : undefined;
    const known = choicesOf(spec).map(({ id }) => id);
    return [name, { label: named(spec, name), ...(known.length > 0 ? { values: known } : {}), ...(items ? { items } : {}) }];
  }));
}

const rowSpec = (property: JsonValue | undefined) => (isJsonObject(property) && property["type"] === "array" ? property["items"] : property);
export const rowsOf = (value: JsonValue | undefined): JsonValue[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

function kindOf(property: JsonValue | undefined, value: JsonValue | undefined, sent: boolean): DrawnField["kind"] {
  const spec = isJsonObject(property) ? property : {};
  if (nested(value) || spec["type"] === "array" || spec["type"] === "object") return "list";
  if (text(spec["contentMediaType"]).startsWith("image/") || IMAGE.test(text(value))) return "image";
  if (!sent || !isJsonObject(property)) return "fact";
  if (choicesOf(property).length > 0) return "choice";
  if (spec["type"] === "integer" || spec["type"] === "number") return "number";
  return spec["format"] === "date" || spec["format"] === "time" ? spec["format"] : spec["type"] === "string" ? "text" : "fact";
}

function fieldsOf(schema: JsonObject | undefined, values: JsonObject, sent: boolean): [string, DrawnField][] {
  const properties = propertiesOf(schema);
  return [...new Set([...Object.keys(properties), ...Object.keys(values)])].map((name) => {
    const [property, value] = [properties[name], values[name]];
    const [label, kind] = [named(property, name), kindOf(property, value, sent)];
    const items = kind === "list" ? itemsOf(rowSpec(property), rowsOf(value)) : undefined;
    const choices = kind === "choice" ? choicesOf(property).map(({ id, label: choice, detail }) => ({ id, label: choice, detail })) : undefined;
    const stays = sent || (kind === "list" ? !items : MONEY.test(readable(name)) || MONEY.test(label) || MONEY.test(shown(value)));
    return [name, { label, kind, stays, ...(choices ? { choices } : {}), ...(items ? { items } : {}) }];
  });
}

export function drawnSpec(tool: DrawnTool, { fields, facts = {} }: DrawnValues): DrawnSpec {
  const known = [...fieldsOf(tool.factsSchema, facts, false), ...fieldsOf(tool.schema, fields, true)];
  return { name: tool.name, app: tool.app ?? null, does: tool.description.slice(0, DOES), fields: Object.fromEntries(known) };
}

const itemLabels = (items: DrawnItems = {}): string[] => Object.values(items).flatMap(({ label, items: inner }) => [label, ...itemLabels(inner)]);

export function drawnWords({ name, app, fields }: DrawnSpec): string[] {
  const own = Object.values(fields).flatMap(({ label, choices = [], items }) => [label, ...choices.map((choice) => choice.label), ...itemLabels(items)]);
  return [...new Set([...[app ?? "", readable(name), ...own].flatMap(wordsIn), ...DRAWN_WORDS])];
}

export function strangeWords(spec: DrawnSpec, written: string): string[] {
  const one = (word: string) => word.replace(/s$/u, "");
  const known = new Set(drawnWords(spec).map(one));
  return wordsIn(written).filter((word) => !known.has(one(word)));
}
