import { words } from "./normalise";
import type { BarsPart, ComparePart, Part, StatsPart, TimelinePart, View } from "./view";

type Stat = StatsPart["items"][number];
type Charted = { label: string; figures: number[] };

const SMALL_BARS = 6;
const SMALL: Part["kind"][] = ["stats", "steps", "text", "shares", "amounts"];
const RUN = 3;
const SHORT_WORD = 2;
const PLURAL = 2;
const NEARLY = Math.log10(1.1) / 3;
const YEAR = /(?<!\d)\d{4}(?!\d)/u;
const BEFORE_OUR_ERA = /\bbc/iu;
const THOUSANDS = /^\d{1,3}(?:[.,]\d{3})+$/u;

const isSmall = (part: Part) => (part.kind === "bars" ? part.rows.length <= SMALL_BARS : SMALL.includes(part.kind));
const spaced = (text: string) => ` ${words(text).join(" ")} `;

const sameWord = (a: string, b: string) => Math.abs(a.length - b.length) <= PLURAL && (a.startsWith(b) || b.startsWith(a));

function names(text: string, thing: string): boolean {
  const said = words(text);
  return spaced(text).includes(spaced(thing)) || words(thing).some((word) => word.length > SHORT_WORD && said.some((one) => one.length > SHORT_WORD && sameWord(one, word)));
}

function figuresIn(text: string): number[] {
  return (text.match(/\d+(?:[.,]\d+)*/gu) ?? []).map((found) => Number(THOUSANDS.test(found) ? found.replace(/[.,]/gu, "") : found.replace(",", ".")));
}

function sameFigure(a: number, b: number): boolean {
  if (a === 0 || b === 0) return a === b;
  const thousands = Math.log10(a / b) / 3;
  return Math.abs(thousands - Math.round(thousands)) < NEARLY;
}

function chartedBy(part: Part): Charted[] {
  if (part.kind === "bars") return part.rows.map(({ label, low, high }) => ({ label, figures: [low, high] }));
  if (part.kind === "shares") return part.rows.map(({ label, share }) => ({ label, figures: [share] }));
  return part.kind === "line" ? part.series.map(({ label, values }) => ({ label, figures: values })) : [];
}

function inChart({ label, value, detail }: Stat, rows: Charted[]): boolean {
  const figures = figuresIn(`${value} ${detail}`);
  if (figures.length === 0) return rows.some((row) => spaced(row.label) === spaced(value));
  return rows.some((row) => names(`${label} ${value} ${detail}`, row.label) && figures.some((figure) => row.figures.some((charted) => sameFigure(figure, charted))));
}

function inMatrix({ label, value }: Stat, { columns, rows }: ComparePart): boolean {
  if (!/\d/u.test(value)) return false;
  return rows.some(([fact = "", ...cells]) => cells.some((cell, index) => spaced(cell).includes(spaced(value)) && names(label, `${fact} ${columns[index + 1] ?? ""}`)));
}

function ordered(rows: BarsPart["rows"]): BarsPart["rows"] {
  const counts = (pattern: RegExp) => rows.every(({ label }) => pattern.test(label));
  if (counts(/^\d/u)) return rows.toSorted((a, b) => (figuresIn(a.label)[0] ?? 0) - (figuresIn(b.label)[0] ?? 0));
  return counts(/\d/u) ? rows : rows.toSorted((a, b) => b.high - a.high);
}

function dated(events: TimelinePart["events"]): TimelinePart["events"] {
  const certain = events.every(({ when }) => YEAR.test(when) && !BEFORE_OUR_ERA.test(when));
  const yearOf = ({ when }: TimelinePart["events"][number]) => Number(YEAR.exec(when)?.[0]);
  return certain ? events.toSorted((a, b) => yearOf(a) - yearOf(b)) : events;
}

function inOrder(part: Part, isLit: (label: string) => boolean): Part {
  if (part.kind === "timeline") return { ...part, events: dated(part.events) };
  return part.kind === "bars" ? { ...part, rows: ordered(part.rows), highlight: isLit(part.highlight) ? part.highlight : "" } : part;
}

function withoutRepeats(part: Part, others: Part[]): Part | null {
  if (part.kind === "stats") {
    const items = part.items.filter((item) => !others.some((other) => (other.kind === "compare" ? inMatrix(item, other) : inChart(item, chartedBy(other)))));
    return items.length > 0 ? { ...part, items } : null;
  }
  const rows = chartedBy(part);
  const shown = (other: Charted[]) => rows.every((row) => other.some(({ label, figures }) => label === row.label && row.figures.every((figure) => figures.includes(figure))));
  return rows.length > 0 && others.some((other) => shown(chartedBy(other))) ? null : part;
}

export function arrange({ lead, parts }: Pick<View, "lead" | "parts">, building = false): Part[][] {
  const isLit = (label: string) => (lead ? names(lead, label) : building);
  const lines: Part[][] = [];
  let waiting: Part[] = [];
  for (const written of parts) {
    const kept = withoutRepeats(written, [...lines.flat(), ...waiting]);
    if (!kept) continue;
    const part = inOrder(kept, isLit);
    const before = waiting.flatMap((one) => (one.kind === "stats" ? (withoutRepeats(one, [part]) ?? []) : [one]));
    const isRun = part.kind === "steps" && before.every(({ kind }) => kind === "steps");
    const fits = isRun ? before.length + 1 === RUN : before.length === 1 && isSmall(part);
    waiting = [];
    if (fits) lines.push([...before, part]);
    else if (isRun) waiting = [...before, part];
    else {
      if (before.length > 0) lines.push(before);
      if (isSmall(part)) waiting = [part];
      else lines.push([part]);
    }
  }
  return waiting.length > 0 && !building ? [...lines, waiting] : lines;
}
