import { hasValue, isJsonObject, type Candidate, type Effects, type JsonObject, type JsonValue, type Party } from "@kevinxu-cmd/genui-kit";

export const VERDICTS = [
  { name: "Comment", about: "Submit general feedback without explicit approval.", ask: "Leave a comment" },
  { name: "Approve", about: "Submit feedback and approve merging these changes.", ask: "Leave a comment" },
  { name: "Request changes", about: "Submit feedback suggesting changes.", ask: "Say what needs to change" },
] as const;

export type Verdict = typeof VERDICTS[number]["name"];
export type ReviewFields = { pull?: Candidate | null; verdict?: JsonValue; comment?: JsonValue };
export type PullFile = { filename: string; additions: number; deletions: number; patch: string | null };
export type Pull = {
  id: string; owner: string; repo: string; number: number; title: string;
  author: { id: string; label: string; login: string };
  base: string; branch: string; commits: number; head: string; opened: string; description: string;
  files: PullFile[];
};
export type ReviewContext = { pull: Pull } | { waiting: Candidate[] };

const isText = (value: JsonValue | undefined): value is string => typeof value === "string";
const isCount = (value: JsonValue | undefined): value is number => typeof value === "number";

const isCandidate = (value: JsonValue | undefined): value is Candidate =>
  isJsonObject(value) && isText(value.id) && isText(value.label) && isText(value.detail) && value.value !== undefined;

const isFile = (value: JsonValue): value is PullFile =>
  isJsonObject(value) && isText(value.filename) && isCount(value.additions) && isCount(value.deletions) && (value.patch === null || isText(value.patch));

const isAuthor = (value: JsonValue | undefined): value is Pull["author"] =>
  isJsonObject(value) && isText(value.id) && isText(value.label) && isText(value.login);

const isPull = (value: JsonValue | undefined): value is Pull =>
  isJsonObject(value) && [value.id, value.owner, value.repo, value.title, value.base, value.branch, value.head, value.opened, value.description].every(isText)
  && isCount(value.number) && isCount(value.commits) && isAuthor(value.author) && Array.isArray(value.files) && value.files.every(isFile);

export const pullOf = (fields: JsonObject): Candidate | null => (isCandidate(fields.pull) ? fields.pull : null);
export const commentOf = (fields: JsonObject): string => (isText(fields.comment) ? fields.comment : "");

export const pullCandidate = ({ id, owner, repo, number, title, author, head }: Pull): Candidate => ({
  id,
  label: title,
  detail: `${author.label} · ${owner}/${repo} #${String(number)}`,
  value: { author: { id: author.id, label: author.label }, head },
});

export function openPull(fields: JsonObject, context: JsonValue | undefined): Pull | null {
  const pull = isJsonObject(context) ? context.pull : undefined;
  return isPull(pull) && pull.id === pullOf(fields)?.id ? pull : null;
}

export function waitingIn(fields: JsonObject, context: JsonValue | undefined): Candidate[] | null {
  const waiting = isJsonObject(context) ? context.waiting : undefined;
  if (fields.pull === null || pullOf(fields) || !Array.isArray(waiting)) return null;
  return waiting.every(isCandidate) ? waiting : null;
}

export const reviewQuery = (fields: JsonObject): JsonValue | null => (fields.pull === null ? null : { pull: pullOf(fields)?.id ?? null });

const chosenIn = ({ verdict }: JsonObject): Verdict | null => VERDICTS.find(({ name }) => name === verdict)?.name ?? null;

export function needsComment(fields: JsonObject): boolean {
  const verdict = chosenIn(fields);
  return verdict !== null && verdict !== "Approve";
}

function headOf(candidate: Candidate | null): string | null {
  const value = candidate?.value;
  return isJsonObject(value) && isText(value.head) ? value.head : null;
}

export const isStale = (fields: JsonObject, pull: Pull | null): boolean => pull !== null && headOf(pullOf(fields)) !== pull.head;
export const verdictOf = (fields: JsonObject, pull: Pull | null): Verdict | null => (isStale(fields, pull) ? null : chosenIn(fields));

export const choosing = (verdict: Verdict, fields: JsonObject, pull: Pull | null): ReviewFields =>
  pull && isStale(fields, pull) ? { verdict, pull: pullCandidate(pull) } : { verdict };

export function confirm(fields: JsonObject, context?: JsonValue): { label: string; ready: boolean } {
  const verdict = verdictOf(fields, openPull(fields, context));
  return { label: verdict ?? "Submit review", ready: verdict !== null };
}

function authorOf(candidate: Candidate | null): Party | null {
  const author = isJsonObject(candidate?.value) ? candidate.value.author : undefined;
  return isJsonObject(author) && isText(author.id) && isText(author.label) ? { id: author.id, label: author.label } : null;
}

export function reviewEffects(fields: JsonObject): Effects {
  const author = authorOf(pullOf(fields));
  if (!author || !chosenIn(fields)) throw new Error("The review cannot be read.");
  return { reaches: [author] };
}

const ASKS = /^(?:please\s+|(?:can|could|will|would)\s+you\s+(?:please\s+)?)?(?:(?:look at|read|check|review|open)\b.*\band\s+)?(approve|request\s+(?:some\s+|a few\s+)?changes|(?:(?:leave|add)\s+a\s+)?comment)\b/iu;
const HOLDS_BACK = /\b(?:if|once|when|after|until|unless|but|not|never|dont)\b|n['’]t\b/iu;

const SAYS = /:\s+|\bsaying\s+(?:that\s+)?/iu;
const GOES_ON = /,\s+|^\s+(?=["“])/u;
const POLITE = /^(?:please|thanks|thank you)\W*$/iu;

function commentIn(rest: string, verdict: Verdict): string {
  const start = SAYS.exec(rest) ?? (needsComment({ verdict }) ? GOES_ON.exec(rest) : null);
  if (!start) return "";
  const said = rest.slice(start.index + start[0].length).trim();
  const comment = /^["“]([^"”]+)/u.exec(said)?.[1] ?? said;
  return POLITE.test(comment) ? "" : comment.charAt(0).toUpperCase() + comment.slice(1);
}

function verdictIn(verb: string, text: string): Verdict | null {
  if (verb.startsWith("request")) return "Request changes";
  if (verb.endsWith("comment")) return "Comment";
  return HOLDS_BACK.test(text) ? null : "Approve";
}

export function readReview(text: string): JsonObject {
  const asked = ASKS.exec(text.trim());
  const verdict = asked?.[1] ? verdictIn(asked[1].toLowerCase(), text) : null;
  if (!asked || !verdict) return {};
  const comment = commentIn(text.trim().slice(asked[0].length), verdict);
  return comment === "" ? { verdict } : { verdict, comment };
}

export function describe(patch: JsonObject, fields: JsonObject): string {
  const verdict = chosenIn(patch);
  if (verdict) return `${verdict} chosen.${needsComment(patch) && !hasValue(fields.comment) ? " Write a comment to continue." : ""}`;
  const pull = pullOf(patch);
  return pull ? `${pull.label} is open.` : "";
}
