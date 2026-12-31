import type { DrawnField, DrawnItems, DrawnSpec } from "./drawing";
import type { KitColors } from "./kit-look";

export type DrawnPiece = { name: string; label: string; items: DrawnItems };
export type PieceLook = Pick<KitColors, "dark" | "ground" | "text" | "quiet" | "line" | "accent">;
export type PieceTool = Pick<DrawnSpec, "name" | "app">;

const MARK = /^(?!(?:show|each|named)$)[a-z][\w-]*$/iu;
const MOST_STATES = 6;

export const pathOf = (path: string, key: string): string => `${path}/${key}`;
export const canBeDrawn = ({ kind, items, stays }: DrawnField): boolean => kind === "list" && items !== undefined && !stays;
export const isState = (key: string, { values }: DrawnItems[string]): boolean => values !== undefined && values.length <= MOST_STATES && MARK.test(key);
