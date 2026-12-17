import { words } from "./normalise";
import type { Decision, GenuiConfig } from "./types";

const STOPWORDS = new Set([
  "a", "an", "the", "to", "of", "for", "in", "on", "at", "with", "and", "or", "is", "are", "be", "it",
  "my", "our", "me", "i", "you", "that", "this", "by", "from", "as", "so", "please",
]);

const DAYS = new Set(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "today", "tonight", "tomorrow"]);
const MONTHS = new Set([
  "january", "february", "march", "april", "june", "july", "august", "september", "october", "november", "december",
  "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
]);

function token(word: string): string {
  if (DAYS.has(word)) return "#day";
  if (MONTHS.has(word)) return "#month";
  if (/^\d+$/u.test(word) || word === "noon" || word === "midnight") return "#number";
  if (word.length > 4 && /(?:s|x|z|ch|sh)es$/u.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

const contentWords = (phrase: string) => [
  ...new Set(words(phrase).filter((word) => !STOPWORDS.has(word) && (word.length > 1 || /\d/u.test(word))).map(token)),
];

function phraseScore(said: Set<string>, phrase: string[]): number {
  const found = phrase.filter((word) => said.has(word)).length;
  return found / phrase.length / Math.sqrt(phrase.length);
}

export function createOfflineMatcher(
  config: GenuiConfig,
  options: { temperature?: number; noneScore?: number } = {},
): (text: string) => Decision {
  const temperature = options.temperature ?? 0.1;
  const noneScore = options.noneScore ?? 0.22;
  const phrases = Object.entries(config.actions).map(([id, spec]) => ({
    id,
    phrases: [...spec.examples, ...(spec.pins ?? []), spec.criterion].map(contentWords).filter((p) => p.length > 0),
  }));
  return (text) => {
    const said = new Set(contentWords(text));
    const scores: [string, number][] = [
      ["none", noneScore],
      ...phrases.map(({ id, phrases: list }): [string, number] => [id, Math.max(0, ...list.map((p) => phraseScore(said, p)))]),
    ];
    const top = Math.max(...scores.map(([, score]) => score));
    const weights = scores.map(([id, score]): [string, number] => [id, Math.exp((score - top) / temperature)]);
    const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
    const probabilities = Object.fromEntries(weights.map(([id, weight]) => [id, weight / total]));
    const action = scores.reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
    return { action, probabilities, source: "offline", model: "offline" };
  };
}
