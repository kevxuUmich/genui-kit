import type { ClassifyInput, PickInput } from "./bindings";

export type Question = { type: "choice"; instructions: string; criteria: Record<string, string> };

export const criteriaOf = (options: ClassifyInput["options"]): Record<string, string> => Object.fromEntries(options.map(({ name, definition }) => [name, definition] as const));

const nameOf = (index: number) => `q${String(index)}`;

export const questionsOf = ({ questions }: PickInput): Record<string, Question> =>
  Object.fromEntries(questions.map(({ question, options }, index) => [nameOf(index), { type: "choice", instructions: question, criteria: criteriaOf(options) }] as const));

export const picksOf = ({ questions }: PickInput, answers: Record<string, { choice?: unknown } | undefined> = {}): Record<string, string> =>
  Object.fromEntries(questions.flatMap(({ field }, index) => {
    const choice = answers[nameOf(index)]?.choice;
    return typeof choice === "string" ? [[field, choice] as const] : [];
  }));
