/* Copyright (c) 2026 Shapeshift contributors. MIT License. */
import { DEFAULT_THRESHOLDS } from "./thresholds";
import type { Decision, Thresholds } from "./types";

export type UiState =
  | { kind: "input" }
  | { kind: "ghost"; action: string }
  | { kind: "choose"; options: [string, string] }
  | { kind: "committed"; action: string; forced?: boolean };

export type DecideMemory = {
  ui: UiState;
  challenger: { action: string; wins: number } | null;
  forcedText: string | null;
};

export const initialMemory: DecideMemory = { ui: { kind: "input" }, challenger: null, forcedText: null };

export function levenshtein(a: string, b: string): number {
  const shorter = Math.min(a.length, b.length);
  let start = 0;
  while (start < shorter && a.charCodeAt(start) === b.charCodeAt(start)) start++;
  let end = 0;
  while (end < shorter - start && a.charCodeAt(a.length - end - 1) === b.charCodeAt(b.length - end - 1)) end++;
  if (start + end === shorter) return Math.abs(a.length - b.length);
  return editDistance(a.slice(start, a.length - end), b.slice(start, b.length - end));
}

function editDistance(a: string, b: string): number {
  let prev = Uint32Array.from({ length: b.length + 1 }, (_, i) => i);
  let cur = new Uint32Array(prev.length);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const substitution = (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, substitution);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length] ?? 0;
}

export function changedSubstantially(from: string, to: string, ratio = DEFAULT_THRESHOLDS.forcedChangeRatio): boolean {
  const len = Math.max(from.length, to.length, 1);
  return levenshtein(from, to) > ratio * len;
}

const ranked = (decision: Decision) => Object.entries(decision.probabilities).sort((a, b) => b[1] - a[1]);
const isLocal = (decision: Decision) => decision.source === "user" || decision.source === "pin";

function closePair(pairs: [string, number][], t: Thresholds): [string, string] | null {
  const [first, second] = pairs;
  if (!first || !second) return null;
  const [a, pa] = first;
  const [b, pb] = second;
  if (a === "none" || b === "none") return null;
  return pa > t.chooseFloor && pb > t.chooseFloor && pa - pb < t.chooseGap ? [a, b] : null;
}

export function rawState(decision: Decision, t: Thresholds): UiState {
  const top = decision.action;
  if (isLocal(decision) && top !== "none") return { kind: "committed", action: top };
  const p1 = decision.probabilities[top] ?? 0;
  if (top === "none" || p1 < t.inputBelow) {
    const options = top === "none" ? null : closePair(ranked(decision).filter(([k]) => k !== "none"), t);
    return options ? { kind: "choose", options } : { kind: "input" };
  }
  const options = closePair(ranked(decision), t);
  if (options) return { kind: "choose", options };
  if (p1 < t.commitAt) return { kind: "ghost", action: top };
  return { kind: "committed", action: top };
}

const settled = (ui: UiState): DecideMemory => ({ ui, challenger: null, forcedText: null });

function held(mem: DecideMemory, current: string, decision: Decision, t: Thresholds): DecideMemory {
  const top = decision.action;
  const p1 = decision.probabilities[top] ?? 0;
  const currentP = decision.probabilities[current] ?? 0;
  if (top === current) return settled(mem.ui);
  if (top === "none") {
    if (currentP < t.dropBelow) return settled({ kind: "input" });
    return { ...mem, challenger: null };
  }
  if (p1 >= t.challengerOverride) return settled({ kind: "committed", action: top });
  const wins = mem.challenger?.action === top ? mem.challenger.wins + 1 : 1;
  if (wins >= t.challengerWins && p1 >= t.inputBelow) return settled(rawState(decision, t));
  if (currentP < t.dropBelow && p1 < t.inputBelow) return settled({ kind: "input" });
  return { ui: mem.ui, challenger: { action: top, wins }, forcedText: null };
}

export function decide(mem: DecideMemory, decision: Decision, text: string, t: Thresholds): DecideMemory {
  if (!text.trim()) return initialMemory;
  const prev = mem.ui;
  if (prev.kind === "committed" && prev.forced && mem.forcedText !== null) {
    if (!changedSubstantially(mem.forcedText, text, t.forcedChangeRatio)) return mem;
  }
  if (isLocal(decision) && decision.action !== "none") return settled({ kind: "committed", action: decision.action });
  if (prev.kind === "committed" && !prev.forced) return held(mem, prev.action, decision, t);
  return settled(rawState(decision, t));
}

export function force(action: string, text: string): DecideMemory {
  return { ui: { kind: "committed", action, forced: true }, challenger: null, forcedText: text };
}

export function promote(mem: DecideMemory): DecideMemory {
  if (mem.ui.kind !== "ghost") return mem;
  return settled({ kind: "committed", action: mem.ui.action });
}

export function activeAction(ui: UiState): string | null {
  return ui.kind === "committed" || ui.kind === "ghost" ? ui.action : null;
}

export function fillTarget(memory: DecideMemory, decision: Decision, t: Thresholds): string | null {
  const raw = rawState(decision, t);
  const shown = memory.ui;
  if (raw.kind !== "committed" || shown.kind !== "committed") return null;
  return raw.action === shown.action ? raw.action : null;
}

export function pinChallenge(pinned: string, decision: Decision, t: Thresholds): [string, string] | null {
  const top = decision.action;
  if (decision.source !== "model" || top === pinned || top === "none") return null;
  return (decision.probabilities[top] ?? 0) >= t.challengerOverride ? [pinned, top] : null;
}
