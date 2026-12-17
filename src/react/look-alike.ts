import type { JsonObject, JsonValue } from "../core";

export interface LookAlikeProps<F extends JsonObject = JsonObject, C extends JsonValue = JsonValue> {
  fields: F;
  context: C | undefined;
  set: (patch: Partial<F>) => void;
  size: "card" | "panel";
  mode: "compose" | "approve" | "record";
}
