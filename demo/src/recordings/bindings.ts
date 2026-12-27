import { normalise } from "@kevinxu-cmd/genui-kit";
import type { ClassifyAnswer, Classifier, Writer, WriterInput } from "@kevinxu-cmd/genui-kit/server";
import { namedGuests } from "../parse/event";
import seeded from "./recordings.json" with { type: "json" };

type Answer = { decision: ClassifyAnswer; entities?: Record<string, string[]>; texts?: Record<string, string> };
export type Recordings = {
  source: "seeded" | "recorded";
  recordedAt: string | null;
  wording: string;
  models: { decide: string | null; write: string | null };
  answers: Record<string, Answer>;
};

const TYPESAFE_MAX_OPTIONS = 255;

export const recordings = seeded as Recordings;

const answerTo = (from: Recordings, text: string): Answer | undefined => from.answers[normalise(text)];

function topOf(decision: ClassifyAnswer): string {
  const [top] = Object.entries(decision.probabilities).sort((a, b) => b[1] - a[1]);
  return top?.[0] ?? "none";
}

export function recordedClassifier(from: Recordings): Classifier {
  return {
    maxOptions: TYPESAFE_MAX_OPTIONS,
    classify: (input) => Promise.resolve(answerTo(from, input.text)?.decision ?? null),
  };
}

export function recordedWriter(from: Recordings): Writer {
  const answerFor = (input: WriterInput) => {
    const answer = answerTo(from, input.text);
    return answer && topOf(answer.decision) === input.action.id ? answer : undefined;
  };
  return {
    entities: (input) => {
      const recorded = answerFor(input)?.entities;
      if (!recorded && input.action.id === "post_message") {
        const channel = input.text.match(/(?:^|\s)#([\w-]+)/u)?.[1] ?? (normalise(input.text) === "post a message" ? "demo" : null);
        return Promise.resolve(channel ? { channel: [channel] } : null);
      }
      if (recorded || input.action.id !== "create_event") return Promise.resolve(recorded ?? null);
      const guests = namedGuests(input.text);
      return Promise.resolve(guests.length ? { guests } : null);
    },
    texts: (input) => Promise.resolve(answerFor(input)?.texts ?? null),
  };
}
