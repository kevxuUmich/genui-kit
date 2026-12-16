export type Priority = "urgent" | "high" | "low";
export type Issue = { priority?: Priority; status: "todo"; position: 0 };

const PRIORITIES: [Priority, RegExp][] = [
  ["urgent", /\b(?:urgent|urgently|asap|p0|critical|blocker)\b/iu],
  ["high", /\b(?:high[- ]priority|high pri|important|p1)\b/iu],
  ["low", /\b(?:low[- ]priority|low pri|p3|whenever|someday)\b/iu],
];

export function readIssue(text: string): Issue {
  const found = PRIORITIES.find(([, words]) => words.test(text));
  return found ? { priority: found[0], status: "todo", position: 0 } : { status: "todo", position: 0 };
}
