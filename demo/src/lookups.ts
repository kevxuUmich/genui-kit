import { words, type Candidate } from "@kevinxu-cmd/genui-kit";
import { channels } from "./data/channels";
import { files } from "./data/files";
import { people } from "./data/people";

const FILLER = new Set(["the", "a", "an", "my", "our"]);

function search(candidates: Candidate[]): (query: string) => Promise<Candidate[]> {
  return (query) => {
    const wanted = words(query).filter((word) => !FILLER.has(word));
    const matches = (candidate: Candidate) => {
      const known = words(`${candidate.label} ${candidate.detail}`);
      return wanted.every((word) => known.some((have) => have.startsWith(word)));
    };
    return Promise.resolve(wanted.length === 0 ? [] : candidates.filter(matches));
  };
}

export const lookups = { contact: search(people), file: search(files), channel: search(channels) };
