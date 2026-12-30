import { flowRows, type FlowLink } from "./flow";

type Fields = Record<string, unknown>;

export type TextPart = { kind: "text"; title: string; body: string };
export type StatsPart = { kind: "stats"; title: string; period: string; items: { label: string; value: string; detail: string }[] };
export type BarsPart = { kind: "bars"; title: string; unit: string; period: string; rows: { label: string; low: number; high: number }[]; highlight: string };
export type SharesPart = { kind: "shares"; title: string; unit: string; period: string; rows: { label: string; share: number }[] };
export type LinePart = { kind: "line"; title: string; unit: string; period: string; x: string[]; series: { label: string; values: number[] }[] };
export type TablePart = { kind: "table"; title: string; columns: string[]; rows: string[][] };
export type ComparePart = { kind: "compare"; title: string; columns: string[]; rows: string[][] };
export type TimelinePart = { kind: "timeline"; title: string; events: { when: string; what: string; detail: string }[] };
export type StepsPart = { kind: "steps"; title: string; items: { label: string; time: string; detail: string }[] };
export type AmountsPart = { kind: "amounts"; title: string; items: { label: string; amount: string; detail: string }[] };
export type FlowPart = { kind: "flow"; title: string; links: FlowLink[] };
export type Part = TextPart | StatsPart | BarsPart | SharesPart | LinePart | TablePart | ComparePart | TimelinePart | StepsPart | AmountsPart | FlowPart;
export type PartKind = Part["kind"];
export type View = { title: string; lead: string; parts: Part[] };

export const VIEW_LIMITS = Object.freeze({ parts: 6, rows: 12, columns: 6, points: 50, series: 4, slices: 4, title: 80, lead: 120, label: 60, cell: 140, body: 600 });

const ROUNDED_WHOLE = 101;
const COMPARED = [2, 3];
const ARROWS = ["From", "Answer", "To", "Detail"];
const CHARTS: PartKind[] = ["bars", "line", "shares"];
const MULTIPLE = /\b(?:(?:doubl|tripl|quadrupl|halv)(?:e|ed|es|ing)|twice (?:as|the|its)|\d[\d.]*x|(?:\d[\d.,]*|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+ty|hundred)[ -]?(?:fold|times(?! (?:a|per|each|every)\b)))\b/iu;
const STEADY = /\bsteadily\b/iu;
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

function list<T>(value: unknown, max: number, read: (item: unknown, index: number) => T): T[] {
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

function barsOf(part: Fields): Pick<BarsPart, "rows" | "highlight"> {
  const rows = records(part.rows, VIEW_LIMITS.rows, range);
  const highlight = typeof part.highlight === "string" ? part.highlight.trim() : "";
  return { rows, highlight: rows.filter((row) => row.label === highlight).length === 1 ? highlight : "" };
}

function sharesOf(part: Fields): SharesPart["rows"] {
  const rows = records(part.rows, VIEW_LIMITS.rows, (row) => ({ label: label(row.label), share: amount(row.share) }));
  return rows.every(({ share }) => share > 0) ? rows.toSorted((a, b) => b.share - a.share) : refuse();
}

function gridOf(part: Fields): Pick<TablePart, "columns" | "rows"> {
  const rows = list(part.rows, VIEW_LIMITS.rows, (row) => list(row, VIEW_LIMITS.columns, cell));
  const written = Array.isArray(part.columns) ? (part.columns as unknown[]) : refuse();
  const cornered = rows.every((row) => row.length === written.length + 1) ? ["", ...written] : written;
  const columns = list(cornered, VIEW_LIMITS.columns, (column, index) => (index === 0 ? optionalText(column, VIEW_LIMITS.label) : label(column)));
  return rows.every((row) => row.length === columns.length) ? { columns, rows } : refuse();
}

function linksOf(part: Fields): FlowLink[] {
  const spelled = new Map<string, string>();
  const box = (value: unknown) => {
    const written = label(value);
    const known = spelled.get(written.toLowerCase()) ?? written;
    spelled.set(written.toLowerCase(), known);
    return known;
  };
  return records(part.links, VIEW_LIMITS.rows, (link) => ({ from: box(link.from), answer: optionalText(link.answer, VIEW_LIMITS.label), to: box(link.to), detail: cell(link.detail) }));
}

const measured = (part: Fields) => ({ unit: label(part.unit), period: optionalText(part.period, VIEW_LIMITS.title) });

const readers: { [K in PartKind]: (part: Fields, title: string) => Extract<Part, { kind: K }> } = {
  text: (part, title) => ({ kind: "text", title, body: text(part.body, VIEW_LIMITS.body) }),
  stats: (part, title) => ({
    kind: "stats",
    title,
    period: optionalText(part.period, VIEW_LIMITS.title),
    items: records(part.items, VIEW_LIMITS.columns, (item) => ({ label: label(item.label), value: label(item.value), detail: cell(item.detail) })),
  }),
  bars: (part, title) => ({ kind: "bars", title, ...measured(part), ...barsOf(part) }),
  shares: (part, title) => ({ kind: "shares", title, ...measured(part), rows: sharesOf(part) }),
  line: (part, title) => ({ kind: "line", title, ...measured(part), ...lineOf(part) }),
  table: (part, title) => ({ kind: "table", title, ...gridOf(part) }),
  compare: (part, title) => ({ kind: "compare", title, ...gridOf(part) }),
  timeline: (part, title) => ({
    kind: "timeline",
    title,
    events: records(part.events, VIEW_LIMITS.rows, (event) => ({ when: label(event.when), what: text(event.what, VIEW_LIMITS.title), detail: cell(event.detail) })),
  }),
  steps: (part, title) => ({
    kind: "steps",
    title,
    items: records(part.items, VIEW_LIMITS.rows, (item) => ({ label: text(item.label, VIEW_LIMITS.title), time: optionalText(item.time ?? "", VIEW_LIMITS.label), detail: cell(item.detail) })),
  }),
  amounts: (part, title) => ({
    kind: "amounts",
    title,
    items: records(part.items, VIEW_LIMITS.rows, (item) => ({ label: label(item.label), amount: label(item.amount), detail: cell(item.detail) })),
  }),
  flow: (part, title) => ({ kind: "flow", title, links: linksOf(part) }),
};

const isKind = (kind: string): kind is PartKind => Object.hasOwn(readers, kind);

export function checkTitle(value: unknown): string | null {
  return typeof value === "string" ? optionalText(value, VIEW_LIMITS.title) || null : null;
}

const turnsBack = (values: number[]) =>
  values.some((value, index) => value > (values[index - 1] ?? value)) && values.some((value, index) => value < (values[index - 1] ?? value));

function contradicts(lead: string, parts: Part[]): boolean {
  if (MULTIPLE.test(lead) && parts.some(({ kind }) => CHARTS.includes(kind))) return true;
  const lines = parts.flatMap((part) => (part.kind === "line" ? part.series : []));
  return STEADY.test(lead) && lines.length > 0 && lines.every(({ values }) => turnsBack(values));
}

export function checkLead(value: unknown, parts: Part[] = []): string | null {
  const lead = typeof value === "string" ? value.trim() : "";
  const fits = lead !== "" && Array.from(graphemes.segment(lead)).length <= VIEW_LIMITS.lead;
  return fits && !contradicts(lead, parts) ? lead : null;
}

function settled(part: Part): Part {
  if (part.kind === "compare" && !COMPARED.includes(part.columns.length - 1)) return { ...part, kind: "table" };
  if (part.kind === "flow" && !flowRows(part.links)) {
    return { kind: "table", title: part.title, columns: ARROWS, rows: part.links.map(({ from, answer, to, detail }) => [from, answer, to, detail]) };
  }
  if (part.kind !== "shares") return part;
  const whole = part.rows.reduce((sum, { share }) => sum + share, 0);
  if (whole <= ROUNDED_WHOLE) return { ...part, rows: part.rows.slice(0, VIEW_LIMITS.slices) };
  return { ...part, kind: "bars", rows: part.rows.map(({ label, share }) => ({ label, low: share, high: share })), highlight: "" };
}

export function checkPart(value: unknown): Part | null {
  const kind = isFields(value) && typeof value.kind === "string" ? value.kind.toLowerCase() : "";
  if (!isFields(value) || !isKind(kind)) return null;
  try {
    return settled(readers[kind](value, text(value.title, VIEW_LIMITS.title)));
  } catch {
    return null;
  }
}

export function checkView(value: unknown): View | null {
  if (!isFields(value) || !Array.isArray(value.parts)) return null;
  const title = checkTitle(value.title);
  const parts = value.parts.flatMap((part) => checkPart(part) ?? []);
  const whole = parts.length > 0 && parts.length === value.parts.length && parts.length <= VIEW_LIMITS.parts;
  return title !== null && whole ? { title, lead: checkLead(value.lead, parts) ?? "", parts } : null;
}
