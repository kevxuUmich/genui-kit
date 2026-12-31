import type { Op } from "../../src/core";
import { defaultRateLimit } from "../../src/server/rate-limit";
import { testCtx } from "./request";

export const NAMED: Record<Op, string> = { decide: "decides", fill: "fills", context: "context answers", run: "runs", observe: "observe events", generate: "views", design: "designs", draw: "drawings", allowances: "limit lists", grant: "grants", revoke: "revokes", undo: "undos" };

export async function limitOf(op: Op): Promise<number> {
  const limit = defaultRateLimit();
  const ctx = testCtx();
  let allowed = 0;
  while (!(await limit(op, ctx))) allowed += 1;
  return allowed;
}
