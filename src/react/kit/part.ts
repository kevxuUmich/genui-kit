import type { ReactNode } from "react";
import type { DrawnField, JsonValue } from "../../core";

export type KitPartProps = { name: string; field: DrawnField; value: JsonValue | undefined; onChange: (value: JsonValue) => void };
export type PartView = (props: KitPartProps) => ReactNode;
