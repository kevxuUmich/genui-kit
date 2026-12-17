import { normalise, words } from "./normalise";
import { matchPin } from "./pins";
import type { Decision, GenuiConfig, Source } from "./types";

export type Correction = { text: string; action: string; savedAt: number };
export type CorrectionStore = {
  list(): Promise<Correction[]>;
  save(text: string, action: string): Promise<void>;
  remove(text: string): Promise<void>;
  subscribe?(listener: () => void): () => void;
};

const KEPT = 200;
const MIN_WORDS = 3;

export const correctable = (text: string): boolean => words(text).length >= MIN_WORDS;

export function keepCorrection(list: Correction[], text: string, action: string, now: number): Correction[] {
  if (!correctable(text)) return list;
  const key = normalise(text);
  return [...list.filter((c) => c.text !== key), { text: key, action, savedAt: now }]
    .sort((a, b) => a.savedAt - b.savedAt)
    .slice(-KEPT);
}

function certain(config: GenuiConfig, action: string, source: Source): Decision {
  const ids = [...Object.keys(config.actions), "none"];
  return { action, probabilities: Object.fromEntries(ids.map((id) => [id, id === action ? 1 : 0])), source, model: null };
}

export function resolveLocal(config: GenuiConfig, corrections: Correction[], text: string): Decision | null {
  const key = normalise(text);
  const corrected = corrections.find((c) => c.text === key && Object.hasOwn(config.actions, c.action));
  if (corrected) return certain(config, corrected.action, "user");
  const pinned = matchPin(config, text);
  return pinned === null ? null : certain(config, pinned, "pin");
}
