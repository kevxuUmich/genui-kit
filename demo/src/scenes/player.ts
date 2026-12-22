import type { Pace, SceneStep } from "./script";

export type Act = SceneStep | { type: "char"; text: string };
export type Beat = { at: number; act: Act };
export type Clock = { t: number; next: number; held: number };
export type Step = { clock: Clock; fire: Act | null; done: boolean };

export const START: Clock = { t: 0, next: 0, held: 0 };
export const STUCK_MS = 10_000;

const GRAPHEMES = new Intl.Segmenter("en", { granularity: "grapheme" });

export const characters = (text: string): string[] => Array.from(GRAPHEMES.segment(text), (part) => part.segment);

function gapsFor(text: string, pace: Pace): number[] {
  const gaps = pace.texts[text];
  if (!gaps) throw new Error(`No pace for "${text}"`);
  const { length } = characters(text);
  if (gaps.length !== length) throw new Error(`The pace for "${text}" has ${String(gaps.length)} gaps for ${String(length)} characters`);
  return gaps;
}

export function timeline(steps: SceneStep[], pace: Pace): Beat[] {
  const beats: Beat[] = [];
  let at = 0;
  for (const step of steps) {
    if (step.type === "type") {
      const gaps = step.pace === "quick" ? null : gapsFor(step.text, pace);
      characters(step.text).forEach((char, i) => {
        at += gaps ? gaps[i] ?? 0 : char === " " ? 82 : 42;
        beats.push({ at, act: { type: "char", text: char } });
      });
      continue;
    }
    beats.push({ at, act: step });
    if (step.type === "wait") at += step.ms;
  }
  return beats;
}

export function end(beats: Beat[]): number {
  const last = beats.at(-1);
  if (!last) return 0;
  return last.at + (last.act.type === "wait" ? last.act.ms : 0);
}

export function still(steps: SceneStep[]): Beat[] {
  const last = steps.findLastIndex((step) => step.type === "confirm");
  return steps
    .slice(0, last < 0 ? steps.length : last)
    .filter((step) => step.type !== "wait")
    .map((act) => ({ at: 0, act }));
}

export function advance(beats: Beat[], clock: Clock, dt: number, ready: (act: Act) => boolean): Step {
  const beat = beats[clock.next];
  const t = clock.t + dt;
  if (!beat) return { clock: { ...clock, t }, fire: null, done: t >= end(beats) };
  if (beat.at > t) return { clock: { ...clock, t, held: 0 }, fire: null, done: false };
  if (!ready(beat.act)) {
    const held = clock.held + dt;
    return { clock: { t: beat.at, next: clock.next, held }, fire: null, done: held >= STUCK_MS };
  }
  let next = clock.next + 1;
  let fire = beat.act;
  while (fire.type === "char") {
    const following = beats[next];
    if (!following || following.at > t || following.act.type !== "char" || !ready(following.act)) break;
    fire = { type: "char", text: fire.text + following.act.text };
    next++;
  }
  return { clock: { t, next, held: 0 }, fire, done: false };
}
