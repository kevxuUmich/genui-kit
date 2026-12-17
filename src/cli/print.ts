import type { JsonValue } from "../core";

export type Row = { text: string; expect: string; action: string; p: number; margin: number; model: string };
export type FieldResult = { field: string; matched: boolean; got: JsonValue; expected: JsonValue; picks: string[]; expectedPicks: string[] };

const two = (n: number) => n.toFixed(2);
const widest = (values: string[]) => Math.max(0, ...values.map((value) => value.length));

export type Section = { title: string; rows: Row[]; minMargin: number | null };

export function caseTable(sections: Section[]): string[] {
  const rows = sections.flatMap((section) => section.rows);
  const text = widest(["phrasing", ...rows.map((row) => row.text)]);
  const action = widest(["answer", ...rows.map((row) => row.action)]);
  const model = widest(["model", ...rows.map((row) => row.model)]);
  const cells = (...values: string[]) => ["", ...values].join("  ").trimEnd();
  const line = (row: Row, minMargin: number | null) => {
    const notes = [
      row.action === row.expect ? null : `expected ${row.expect}`,
      minMargin !== null && row.margin < minMargin ? `margin under ${two(minMargin)}` : null,
    ].filter((note) => note !== null);
    return cells(row.text.padEnd(text), row.action.padEnd(action), two(row.p).padEnd(4), two(row.margin).padEnd(6), row.model.padEnd(model), ...notes);
  };
  return [
    cells("phrasing".padEnd(text), "answer".padEnd(action), "top ", "margin", "model"),
    ...sections.filter((section) => section.rows.length > 0).flatMap((section) => [section.title, ...section.rows.map((row) => line(row, section.minMargin))]),
  ];
}

export function fieldLines(text: string, action: string, results: FieldResult[]): string[] {
  const field = widest(results.map((result) => result.field));
  const line = (result: FieldResult) => {
    const notes = [
      result.matched ? null : `expected ${JSON.stringify(result.expected)}`,
      result.matched || result.expectedPicks.length === 0 ? null : `expected picks ${result.expectedPicks.join(", ")}`,
      result.picks.length === 0 ? null : `left to pick from ${result.picks.join(", ")}`,
    ].filter((note) => note !== null);
    return ["", result.field.padEnd(field), result.matched ? "match" : "miss ", JSON.stringify(result.got), ...notes].join("  ").trimEnd();
  };
  return [`${text} (${action})`, ...results.map(line)];
}

export const passRate = (matched: number, total: number) =>
  `fill: ${String(matched)} of ${String(total)} fields match (${String(total === 0 ? 0 : Math.round((100 * matched) / total))}%)`;
