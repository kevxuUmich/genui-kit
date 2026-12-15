import { words } from "./normalise";
import type { GenuiConfig } from "./types";

const startsWith = (text: string[], pin: string[]) => pin.length > 0 && pin.every((word, i) => text[i] === word);

export function matchPin(config: GenuiConfig, text: string): string | null {
  const said = words(text);
  let best: { action: string; length: number } | null = null;
  for (const [action, spec] of Object.entries(config.actions)) {
    for (const pin of spec.pins ?? []) {
      const pinWords = words(pin);
      if (startsWith(said, pinWords) && pinWords.length > (best?.length ?? 0)) best = { action, length: pinWords.length };
    }
  }
  return best?.action ?? null;
}
