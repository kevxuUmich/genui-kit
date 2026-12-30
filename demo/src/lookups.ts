import { words, type Candidate } from "@kevinxu-cmd/genui-kit";
import { channels } from "./data/channels";
import { files } from "./data/files";
import { people } from "./data/people";
import { pulls } from "./data/pulls";
import { pullCandidate } from "../cards/pull-request/logic";

const FILLER = ["the", "a", "an", "my", "our"];
const PULL_NOUN = ["pr", "prs", "pull", "request", "requests", "s"];

function search(candidates: Candidate[], noun: string[] = []): (query: string) => Promise<Candidate[]> {
  return (query) => {
    const said = words(query).filter((word) => !FILLER.includes(word));
    const wanted = said.filter((word) => !noun.includes(word));
    const matches = (candidate: Candidate) => {
      const known = words(`${candidate.label} ${candidate.detail}`);
      return wanted.every((word) => known.some((have) => have.startsWith(word)));
    };
    return Promise.resolve(said.length === 0 ? [] : candidates.filter(matches));
  };
}

export const lookups = { contact: search(people), file: search(files), channel: search(channels), pull: search(pulls.map(pullCandidate), PULL_NOUN) };
