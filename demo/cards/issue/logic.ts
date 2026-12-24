import { isJsonObject, type Candidate, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";

export type Column = { id: string; label: string };
export type BoardIssue = { id: string; title: string; status: string; priority: string | null; assignee: string | null };
export type BoardContext = { columns: Column[]; issues: BoardIssue[]; nextId: string };
export type IssueFields = {
  title?: string;
  description?: string;
  assignee?: Candidate;
  priority?: JsonValue;
  status?: JsonValue;
  position?: JsonValue;
};
export type Place = { status: string; position: number };

export const LIFT_PX = 4;
export const TILT_DEG = 3;
export const LIFT_SCALE = 1.03;
export const FLIP_MS = 200;
export const SETTLE_MS = 260;
export const EDGE_PX = 40;
export const SCROLL_PX = 14;
export const EASE = "cubic-bezier(.23,1,.32,1)";
const FULL_TILT_SPEED = 0.5;

export const COLUMNS: Column[] = [
  { id: "todo", label: "Todo" },
  { id: "prog", label: "In progress" },
  { id: "rev", label: "In review" },
  { id: "done", label: "Done" },
];

export const PRIORITIES: Partial<Record<string, string>> = { urgent: "Urgent", high: "High", medium: "Medium", low: "Low" };

export const columnsOf = (context: BoardContext | null) => context?.columns ?? COLUMNS;
export const othersIn = (status: string, context: BoardContext | null) => context?.issues.filter((issue) => issue.status === status) ?? [];

function statusOf(fields: JsonObject, columns: Column[]): string {
  const known = columns.find((column) => column.id === fields.status);
  return known?.id ?? columns[0]?.id ?? "";
}

export function placeOf(fields: JsonObject, context: BoardContext | null): Place {
  const status = statusOf(fields, columnsOf(context));
  const asked = typeof fields.position === "number" && Number.isInteger(fields.position) ? fields.position : 0;
  return { status, position: Math.min(Math.max(0, asked), othersIn(status, context).length) };
}

export function moveColumn(fields: JsonObject, by: -1 | 1, columns: Column[]): Place {
  const status = statusOf(fields, columns);
  const next = columns[columns.findIndex((column) => column.id === status) + by];
  if (next) return { status: next.id, position: 0 };
  return { status, position: typeof fields.position === "number" && Number.isInteger(fields.position) && fields.position >= 0 ? fields.position : 0 };
}

export function moveWithin(fields: JsonObject, by: -1 | 1, context: BoardContext): { position: number } {
  const { status, position } = placeOf(fields, context);
  return { position: Math.min(Math.max(0, position + by), othersIn(status, context).length) };
}

export const lifted = (dx: number, dy: number) => Math.hypot(dx, dy) >= LIFT_PX;

export const tilt = (velocityX: number) => Math.max(-TILT_DEG, Math.min(TILT_DEG, (velocityX / FULL_TILT_SPEED) * TILT_DEG)) || 0;

export function edgeScroll(x: number, left: number, right: number): number {
  if (x < left + EDGE_PX) return -SCROLL_PX;
  if (x > right - EDGE_PX) return SCROLL_PX;
  return 0;
}

export const labelOf = (status: string, context: BoardContext | null) => columnsOf(context).find((column) => column.id === status)?.label ?? status;

export function describe(patch: JsonObject, fields: JsonObject, context?: JsonValue): string {
  if (!("status" in patch) && !("position" in patch)) return "";
  const board = contextFor(context);
  const { status, position } = placeOf({ ...fields, ...patch }, board);
  return `${labelOf(status, board)}, ${String(position + 1)} of ${String(othersIn(status, board).length + 1)}.`;
}

export const boardQuery = (): JsonValue => ({ board: "ENG" });

const isText = (value: JsonValue | undefined) => typeof value === "string";
const isTextOrNull = (value: JsonValue | undefined) => value === null || typeof value === "string";
const isColumn = (value: JsonValue): boolean => isJsonObject(value) && isText(value.id) && isText(value.label);
const isIssue = (value: JsonValue): boolean =>
  isJsonObject(value) && isText(value.id) && isText(value.title) && isText(value.status) && isTextOrNull(value.priority) && isTextOrNull(value.assignee);

function isBoardContext(value: JsonValue | undefined): value is BoardContext {
  return (
    isJsonObject(value) &&
    Array.isArray(value.columns) &&
    value.columns.length > 0 &&
    value.columns.every(isColumn) &&
    Array.isArray(value.issues) &&
    value.issues.every(isIssue) &&
    isText(value.nextId)
  );
}

export const contextFor = (value: JsonValue | undefined): BoardContext | null => (isBoardContext(value) ? value : null);

export function initials(label: string): string {
  const words = label.trim().split(/\s+/u).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

export function toneOf(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 997;
  return hash % 6;
}
