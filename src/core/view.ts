type Fields = Record<string, unknown>;

export type TextPart = { kind: "text"; title: string; body: string };
export type StatsPart = { kind: "stats"; title: string; period: string; items: { label: string; value: string; unit: string }[] };
export type BarsPart = { kind: "bars"; title: string; unit: string; period: string; rows: { label: string; low: number; high: number }[] };
export type LinePart = { kind: "line"; title: string; unit: string; period: string; x: string[]; series: { label: string; values: number[] }[] };
export type TablePart = { kind: "table"; title: string; columns: string[]; rows: string[][] };
export type TimelinePart = { kind: "timeline"; title: string; events: { when: string; what: string; detail: string }[] };
export type StepsPart = { kind: "steps"; title: string; items: { label: string; detail: string }[] };
export type Part = TextPart | StatsPart | BarsPart | LinePart | TablePart | TimelinePart | StepsPart;
export type PartKind = Part["kind"];
export type View = { title: string; parts: Part[] };

export const VIEW_LIMITS = Object.freeze({ parts: 6, rows: 12, columns: 6, points: 50, series: 4, title: 80, label: 60, cell: 140, body: 600 });

const graphemes = new Intl.Segmenter();
const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);

function refuse(): never {
  throw new TypeError("Not a part of a view.");
}

function optionalText(value: unknown, max: number): string {
  if (typeof value !== "string") return refuse();
  const whole = value.trim();
  const letters = Array.from(graphemes.segment(whole), ({ segment }) => segment);
  return letters.length > max ? `${letters.slice(0, max - 1).join("")}…` : whole;
}

const text = (value: unknown, max: number): string => optionalText(value, max) || refuse();
const label = (value: unknown) => text(value, VIEW_LIMITS.label);
const cell = (value: unknown) => optionalText(value, VIEW_LIMITS.cell);
const amount = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : refuse());

function list<T>(value: unknown, max: number, read: (item: unknown) => T): T[] {
  return Array.isArray(value) && value.length > 0 && value.length <= max ? value.map(read) : refuse();
}

function records<T>(value: unknown, max: number, read: (item: Fields) => T): T[] {
  return list(value, max, (item) => (isFields(item) ? read(item) : refuse()));
}

function range(row: Fields): BarsPart["rows"][number] {
  const [low, high] = [amount(row.low), amount(row.high)];
  return low <= high ? { label: label(row.label), low, high } : refuse();
}

function lineOf(part: Fields): Pick<LinePart, "x" | "series"> {
  const x = list(part.x, VIEW_LIMITS.points, label);
  const series = records(part.series, VIEW_LIMITS.series, (one) => ({ label: label(one.label), values: list(one.values, VIEW_LIMITS.points, amount) }));
  return x.length > 1 && series.every(({ values }) => values.length === x.length) ? { x, series } : refuse();
}

function tableOf(part: Fields): Pick<TablePart, "columns" | "rows"> {
  const columns = list(part.columns, VIEW_LIMITS.columns, label);
  const rows = list(part.rows, VIEW_LIMITS.rows, (row) => list(row, VIEW_LIMITS.columns, cell));
  return rows.every((row) => row.length === columns.length) ? { columns, rows } : refuse();
}

const measured = (part: Fields) => ({ unit: label(part.unit), period: text(part.period, VIEW_LIMITS.title) });

const readers: { [K in PartKind]: (part: Fields, title: string) => Extract<Part, { kind: K }> } = {
  text: (part, title) => ({ kind: "text", title, body: text(part.body, VIEW_LIMITS.body) }),
  stats: (part, title) => ({
    kind: "stats",
    title,
    period: text(part.period, VIEW_LIMITS.title),
    items: records(part.items, VIEW_LIMITS.columns, (item) => ({ label: label(item.label), value: label(item.value), unit: label(item.unit) })),
  }),
  bars: (part, title) => ({ kind: "bars", title, ...measured(part), rows: records(part.rows, VIEW_LIMITS.rows, range) }),
  line: (part, title) => ({ kind: "line", title, ...measured(part), ...lineOf(part) }),
  table: (part, title) => ({ kind: "table", title, ...tableOf(part) }),
  timeline: (part, title) => ({
    kind: "timeline",
    title,
    events: records(part.events, VIEW_LIMITS.rows, (event) => ({ when: label(event.when), what: text(event.what, VIEW_LIMITS.title), detail: cell(event.detail) })),
  }),
  steps: (part, title) => ({
    kind: "steps",
    title,
    items: records(part.items, VIEW_LIMITS.rows, (item) => ({ label: text(item.label, VIEW_LIMITS.title), detail: cell(item.detail) })),
  }),
};

const isKind = (kind: string): kind is PartKind => Object.hasOwn(readers, kind);

export function checkTitle(value: unknown): string | null {
  return typeof value === "string" ? optionalText(value, VIEW_LIMITS.title) || null : null;
}

export function checkPart(value: unknown): Part | null {
  const kind = isFields(value) && typeof value.kind === "string" ? value.kind.toLowerCase() : "";
  if (!isFields(value) || !isKind(kind)) return null;
  try {
    return readers[kind](value, text(value.title, VIEW_LIMITS.title));
  } catch {
    return null;
  }
}

export function checkView(value: unknown): View | null {
  if (!isFields(value) || !Array.isArray(value.parts)) return null;
  const title = checkTitle(value.title);
  const parts = value.parts.flatMap((part) => checkPart(part) ?? []);
  const whole = parts.length > 0 && parts.length === value.parts.length && parts.length <= VIEW_LIMITS.parts;
  return title !== null && whole ? { title, parts } : null;
}
