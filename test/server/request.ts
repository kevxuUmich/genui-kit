import type { Bindings, Classifier } from "../../src/server";

export const ORIGIN = "https://app.example";

export function post(body: unknown, options: { origin?: string | null; contentType?: string; headers?: Record<string, string> } = {}) {
  const headers = new Headers({ "Content-Type": options.contentType ?? "application/json", ...options.headers });
  const origin = options.origin === undefined ? ORIGIN : options.origin;
  if (origin !== null) headers.set("Origin", origin);
  return new Request(`${ORIGIN}/api/genui`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
}

export const stubLookups = { contact: async () => [], file: async () => [], channel: async () => [] };

export function bindings(overrides: Partial<Bindings> = {}): Bindings {
  return { identify: () => ({ org: "o1", user: "u1" }), origins: [ORIGIN], lookup: stubLookups, run: {}, ...overrides };
}

export function classifier(answer: Classifier["classify"]): Classifier {
  return { maxOptions: 255, classify: answer };
}
