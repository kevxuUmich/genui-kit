import { LRU, type Op } from "../core";
import type { Ctx } from "./bindings";
import { routeError } from "./errors";

type Operation = Op | "checkTool";
const PER_MINUTE: Record<Operation, number> = { decide: 120, fill: 30, context: 60, run: 20, observe: 120, generate: 20, design: 20, checkTool: 60, draw: 20, allowances: 60, grant: 20, revoke: 60, undo: 20 };
const WINDOW_MS = 60_000;

export function defaultRateLimit(): (op: Operation, ctx: Ctx) => Promise<Response | null> {
  const windows = new LRU<string, { start: number; count: number }>(10_000);
  return (op, ctx) => {
    const key = [ctx.org, ctx.user, op].join("\u0000");
    const now = ctx.now.getTime();
    const current = windows.get(key);
    const window = current && now - current.start < WINDOW_MS ? current : { start: now, count: 0 };
    window.count += 1;
    windows.set(key, window);
    return Promise.resolve(window.count > PER_MINUTE[op] ? routeError(429, "limit") : null);
  };
}
