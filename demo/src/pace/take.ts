import { characters, timeline } from "../scenes/player.ts";
import { CHAT_SCENE, HOME_SCENE, SCENE_MESSAGES, type Pace } from "../scenes/script.ts";

export type Take = { value: string; gaps: number[]; last: number | null; wrong: boolean };

export const EMPTY: Take = { value: "", gaps: [], last: null, wrong: false };

export function next(take: Take, text: string, value: string, at: number): Take {
  if (value === "") return EMPTY;
  const typed = text.startsWith(value) && value.startsWith(take.value) && characters(value).length === characters(take.value).length + 1;
  if (take.wrong || !typed) return { ...take, value, wrong: true };
  return { value, gaps: [...take.gaps, take.last === null ? 0 : Math.round(at - take.last)], last: at, wrong: false };
}

export const dayOf = (at: Date): string => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((part) => String(part).padStart(2, "0")).join("-");

export function recorded(body: string, now: Date): Pace {
  const { texts } = JSON.parse(body) as { texts?: Record<string, unknown> };
  const kept = Object.fromEntries(SCENE_MESSAGES.map((text) => [text, texts?.[text]]));
  for (const gaps of Object.values(kept)) {
    if (!Array.isArray(gaps) || !gaps.every((gap) => typeof gap === "number" && Number.isFinite(gap) && gap >= 0)) throw new Error("Every message needs its gaps, each a number of milliseconds.");
  }
  const pace: Pace = { source: "recorded", recordedAt: dayOf(now), texts: kept as Record<string, number[]> };
  for (const steps of [CHAT_SCENE, HOME_SCENE]) timeline(steps, pace);
  return pace;
}

export const paceFile = (pace: Pace): string =>
  `${JSON.stringify(pace, null, 2).replace(/\[\s+([^\]]*?)\s+\]/gu, (_, inner: string) => `[${inner.replace(/\s+/gu, " ")}]`)}\n`;

export const sameOrigin = (origin: string | undefined, host: string | undefined): boolean =>
  origin !== undefined && host !== undefined && URL.canParse(origin) && new URL(origin).host === host;
