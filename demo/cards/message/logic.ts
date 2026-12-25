import { isJsonObject, type Candidate, type Effects, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";

export type MessageFields = { channel?: Candidate; message?: string };
export type Recent = { author: string; text: string; at: string };
export type MessageContext = { channel: string; members: number; recent: Recent[] };

const TONES = 6;

export function isCandidate(value: JsonValue | undefined): value is Candidate {
  return isJsonObject(value) && typeof value.id === "string" && typeof value.label === "string" && typeof value.detail === "string" && value.value !== undefined;
}

export const channelOf = (fields: JsonObject): Candidate | null => (isCandidate(fields.channel) ? fields.channel : null);

export const messageOf = (fields: JsonObject): string => (typeof fields.message === "string" ? fields.message : "");

export function channelQuery(fields: JsonObject): JsonValue | null {
  const channel = channelOf(fields);
  return channel ? { channel: channel.id } : null;
}

export function messageEffects(fields: JsonObject): Effects {
  const channel = channelOf(fields);
  return { reaches: channel ? [{ id: channel.id, label: channel.label }] : [] };
}

const isRecent = (value: JsonValue): value is Recent =>
  isJsonObject(value) && typeof value.author === "string" && typeof value.text === "string" && typeof value.at === "string";

function isMessageContext(value: JsonValue | undefined): value is MessageContext {
  return isJsonObject(value) && typeof value.channel === "string" && typeof value.members === "number" && Array.isArray(value.recent) && value.recent.every(isRecent);
}

export function contextFor(fields: JsonObject, context: JsonValue | undefined): MessageContext | null {
  const channel = channelOf(fields);
  return channel && isMessageContext(context) && context.channel === channel.id ? context : null;
}

export const membersText = (count: number): string => `${String(count)} ${count === 1 ? "member" : "members"}`;

function formatted(at: string, options: Intl.DateTimeFormatOptions, locale?: string, timeZone?: string): string {
  const time = new Date(at);
  if (Number.isNaN(time.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { ...options, ...(timeZone ? { timeZone } : {}) }).format(time);
}

export const timeOf = (at: string, locale?: string, timeZone?: string): string => formatted(at, { hour: "numeric", minute: "2-digit" }, locale, timeZone);

export const dayOf = (at: string, locale?: string, timeZone?: string): string =>
  formatted(at, { weekday: "long", month: "long", day: "numeric" }, locale, timeZone);

export function postLabel(fields: JsonObject): string {
  const channel = channelOf(fields);
  return channel ? `Message ${channel.label}` : "New message";
}

export function initials(label: string): string {
  const words = label.trim().split(/\s+/u).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

export function toneOf(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 997;
  return hash % TONES;
}

export function describe(patch: JsonObject, fields: JsonObject): string {
  const after = channelOf(patch);
  return after && after.id !== channelOf(fields)?.id ? `Posting in ${after.label}` : "";
}
