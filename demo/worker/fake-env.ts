import { env } from "cloudflare:workers";
import type { Ctx } from "@kevinxu-cmd/genui-kit/server";
import type { Env } from "./index";

export const KEYS = { TYPESAFE_API_KEY: "test-key", ANTHROPIC_API_KEY: "test-key" };

export function limiterAllowing(count: number): RateLimit {
  const used = new Map<string, number>();
  return {
    limit: ({ key }) => {
      const now = (used.get(key) ?? 0) + 1;
      used.set(key, now);
      return Promise.resolve({ success: now <= count });
    },
  };
}

export function envWith(overrides: Partial<Env> = {}): Env {
  const open = () => limiterAllowing(Number.POSITIVE_INFINITY);
  return {
    CAP_DECIDE: "500",
    CAP_FILL: "300",
    CAP_GENERATE: "300",
    TYPESAFE_DEFAULT_MODEL: "",
    DAILY_CAP: env.DAILY_CAP,
    VISITOR_DECIDE: open(),
    IP_DECIDE: open(),
    VISITOR_FILL: open(),
    IP_FILL: open(),
    VISITOR_OTHER: open(),
    ...overrides,
  };
}

export const origin = () => `https://${crypto.randomUUID()}.example`;

export const post = (at: string, body: unknown) =>
  new Request(`${at}/api/genui`, { method: "POST", headers: { "Content-Type": "application/json", Origin: at }, body: JSON.stringify(body) });

export function ctxFor(user: string, address = "203.0.113.7"): Ctx {
  return {
    request: new Request("https://demo.example/api/genui", { method: "POST", headers: { "CF-Connecting-IP": address } }),
    signal: new AbortController().signal,
    org: "demo",
    user,
    timeZone: "UTC",
    now: new Date(),
    key: "",
    setHeader: () => undefined,
  };
}
