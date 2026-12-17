import { readNdjson, type FillLine } from "../../src/core";
import type { Bindings, Classifier, Ctx } from "../../src/server";

export const ORIGIN = "https://app.example";

type PostOptions = { origin?: string | null; contentType?: string; headers?: Record<string, string>; signal?: AbortSignal };

export function post(body: unknown, options: PostOptions = {}) {
  const headers = new Headers({ "Content-Type": options.contentType ?? "application/json", ...options.headers });
  const origin = options.origin === undefined ? ORIGIN : options.origin;
  if (origin !== null) headers.set("Origin", origin);
  const init: RequestInit = { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) };
  if (options.signal) init.signal = options.signal;
  return new Request(`${ORIGIN}/api/genui`, init);
}

export function fill(
  text: string,
  action: string,
  options: { user?: string; timeZone?: string; headers?: Record<string, string>; signal?: AbortSignal } = {},
) {
  const headers = { ...options.headers, ...(options.user === undefined ? {} : { "X-User": options.user }) };
  const init: PostOptions = { headers };
  if (options.signal) init.signal = options.signal;
  return post({ op: "fill", text, action, timeZone: options.timeZone ?? "America/New_York" }, init);
}

export async function lines(response: Response): Promise<FillLine[]> {
  const out: FillLine[] = [];
  if (!response.body) return out;
  for await (const line of readNdjson(response.body)) out.push(line);
  return out;
}

export const stubLookups = { contact: async () => [], file: async () => [], channel: async () => [] };

export function bindings(overrides: Partial<Bindings> = {}): Bindings {
  const identify = (request: Request) => ({ org: request.headers.get("X-Org") ?? "o1", user: request.headers.get("X-User") ?? "u1" });
  return { identify, origins: [ORIGIN], lookup: stubLookups, run: {}, ...overrides };
}

export function classifier(answer: Classifier["classify"]): Classifier {
  return { maxOptions: 255, classify: answer };
}

export function testCtx(): Ctx {
  const request = post({ op: "decide", text: "x", timeZone: "America/New_York" });
  return { request, signal: request.signal, org: "o1", user: "u1", timeZone: "UTC", now: new Date(), key: "", setHeader: () => undefined };
}
