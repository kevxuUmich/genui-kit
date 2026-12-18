import { rawState, thresholdsFor, type Decision, type GenuiConfig, type UiState } from "../core";
import type { Row } from "./print";

export type Answered = Row & { decision: Decision; ms: number };

function fraction(part: number, total: number): string {
  return `${String(part)}/${String(total)}`;
}

function rate(label: string, part: number, total: number): string {
  return total === 0 ? `${label} untested` : `${fraction(part, total)} ${label}`;
}

function shown(ui: UiState): string[] {
  if (ui.kind === "input") return [];
  return ui.kind === "choose" ? ui.options : [ui.action];
}

export function latencyLine(ms: number[]): string {
  const sorted = [...ms].sort((a, b) => a - b);
  const at = (share: number) => String(Math.round(sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)] ?? 0));
  const count = `${String(sorted.length)} ${sorted.length === 1 ? "decision" : "decisions"}`;
  return `latency p50 ${at(0.5)} ms, p90 ${at(0.9)} ms, max ${at(1)} ms over ${count} asked one at a time`;
}

export function heldSummary(config: GenuiConfig, rows: Answered[]): string {
  const scores = new Map<string, { correct: number; total: number }>();
  const counts = { input: 0, ghost: 0, choose: 0, committed: 0 };
  let correct = 0;
  let wrong = 0;
  let unwanted = 0;
  let missed = 0;
  for (const row of rows) {
    const score = scores.get(row.expect) ?? { correct: 0, total: 0 };
    score.total += 1;
    if (row.action === row.expect) {
      score.correct += 1;
      correct += 1;
    }
    scores.set(row.expect, score);
    const ui = rawState(row.decision, thresholdsFor(config, row.decision));
    counts[ui.kind] += 1;
    if (ui.kind === "committed" && ui.action !== row.expect) wrong += 1;
    if (row.expect === "none") {
      if (ui.kind !== "input") unwanted += 1;
    } else if (!shown(ui).includes(row.expect)) missed += 1;
  }
  const none = scores.get("none")?.total ?? 0;
  const perAction = [...scores].map(([id, score]) => `${id} ${fraction(score.correct, score.total)}`);
  return [
    `held-out answers ${fraction(correct, rows.length)} correct`,
    `  ${perAction.join(", ")}`,
    `held-out UI ${String(counts.committed)} committed (${String(wrong)} wrong), ${String(counts.ghost)} ghost, ${String(counts.choose)} choose, ${String(counts.input)} input`,
    `  ${rate("unwanted suggestions", unwanted, none)}, ${rate("missed actions", missed, rows.length - none)}`,
  ].join("\n");
}
