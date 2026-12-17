import { isJsonObject, type JsonValue } from "./json";
import type { FieldSpec } from "./types";

export function hasValue(value: JsonValue | undefined): boolean {
  if (typeof value === "string") return value.trim() !== "";
  return value !== undefined && value !== null && !(Array.isArray(value) && value.length === 0);
}

function candidate(value: JsonValue): boolean {
  return isJsonObject(value) && Object.keys(value).length === 4 && Object.hasOwn(value, "value")
    && typeof value["id"] === "string" && typeof value["label"] === "string" && typeof value["detail"] === "string";
}

export function validField(spec: FieldSpec, value: JsonValue | undefined): boolean {
  if (value === undefined || value === null) return !spec.required;
  if (spec.required && !hasValue(value)) return false;
  if (spec.kind === "text") return typeof value === "string";
  if (spec.kind === "entity") return spec.many ? Array.isArray(value) && value.every(candidate) : candidate(value);
  return true;
}
