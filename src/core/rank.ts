import { normalise, words } from "./normalise";
import type { Candidate } from "./types";

export function rankCandidates(candidates: Candidate[], query: string, text: string): Candidate[] {
  const said = new Set(words(text));
  const name = normalise(query);
  return candidates
    .map((candidate, order) => ({
      candidate,
      order,
      exact: normalise(candidate.label) === name ? 1 : 0,
      found: [...new Set(words(candidate.detail))].filter((word) => said.has(word)).length,
    }))
    .sort((a, b) => b.exact - a.exact || b.found - a.found || a.order - b.order)
    .map(({ candidate }) => candidate);
}
