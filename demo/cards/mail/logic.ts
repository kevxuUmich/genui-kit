import { isJsonObject, type Candidate, type Effects, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";

export type MailFields = { to?: Candidate[]; attachment?: Candidate | null; subject?: string; body?: string };
export type MailContext = null;

const TONES = 6;
const KINDS: Record<string, string> = { pdf: "PDF", doc: "DOC", docx: "DOC", xls: "XLS", xlsx: "XLS", csv: "XLS", ppt: "PPT", pptx: "PPT", key: "KEY", png: "IMG", jpg: "IMG", jpeg: "IMG", zip: "ZIP" };

export function isCandidate(value: JsonValue | undefined): value is Candidate {
  return isJsonObject(value) && typeof value.id === "string" && typeof value.label === "string" && typeof value.detail === "string" && value.value !== undefined;
}

export const recipients = (fields: JsonObject): Candidate[] => {
  const to = fields.to;
  return Array.isArray(to) ? to.filter(isCandidate) : [];
};

export const mailEffects = (fields: JsonObject): Effects => ({
  reaches: recipients(fields).map(({ id, label, value }) => ({ id: typeof value === "string" ? value : id, label })),
});

export const attachmentOf = (fields: JsonObject): Candidate | null => (isCandidate(fields.attachment) ? fields.attachment : null);

export const textOf = (fields: JsonObject, name: "subject" | "body"): string => {
  const value = fields[name];
  return typeof value === "string" ? value : "";
};

export const without = (people: Candidate[], id: string): Candidate[] => people.filter((person) => person.id !== id);

export function neighbour(ids: string[], removed: string): string | null {
  const at = ids.indexOf(removed);
  if (at === -1) return null;
  return ids[at + 1] ?? ids[at - 1] ?? null;
}

export function initials(label: string): string {
  const words = label.trim().split(/\s+/u).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

export function toneOf(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 997;
  return hash % TONES;
}

export function fileKind(name: string): string {
  const dot = name.lastIndexOf(".");
  return (dot > 0 ? KINDS[name.slice(dot + 1).toLowerCase()] : undefined) ?? "FILE";
}

export const windowTitle = (fields: JsonObject): string => (/^re:/iu.test(textOf(fields, "subject").trim()) ? "Reply" : "New message");

const names = (people: Candidate[]): string => {
  const labels = people.map((person) => person.label);
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} and ${labels.at(-1) ?? ""}` : (labels[0] ?? "");
};

function recipientChange(after: Candidate[], before: Candidate[]): string[] {
  const kept = (list: Candidate[], other: Candidate[]) => list.filter((person) => !other.some((one) => one.id === person.id));
  const removed = kept(before, after);
  const added = kept(after, before);
  return [removed.length > 0 ? `Removed ${names(removed)}` : "", added.length > 0 ? `Added ${names(added)}` : ""].filter(Boolean);
}

function attachmentChange(after: Candidate | null, before: Candidate | null): string {
  if (after) return after.id === before?.id ? "" : `Attached ${after.label}`;
  return before ? `Removed ${before.label}` : "";
}

export function describe(patch: JsonObject, fields: JsonObject): string {
  const sentences = [
    ...(Object.hasOwn(patch, "to") ? recipientChange(recipients(patch), recipients(fields)) : []),
    Object.hasOwn(patch, "attachment") ? attachmentChange(attachmentOf(patch), attachmentOf(fields)) : "",
  ].filter(Boolean);
  return sentences.join(". ");
}
