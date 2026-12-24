import type { Op, RouteError } from "@kevinxu-cmd/genui-kit";
import type { Ctx } from "@kevinxu-cmd/genui-kit/server";
import type { Env } from "./index";

type Limit = [RateLimit, "visitor" | "address"];

function limitsFor(env: Env, op: Op): Limit[] {
  if (op === "decide") return [[env.VISITOR_DECIDE, "visitor"], [env.IP_DECIDE, "address"]];
  if (op === "fill" || op === "generate") return [[env.VISITOR_FILL, "visitor"], [env.IP_FILL, "address"]];
  return [[env.VISITOR_OTHER, "visitor"]];
}

const capOf = (value: string) => (/^\d+$/u.test(value) ? Number(value) : 0);

const refuse = (error: RouteError["error"]) => Response.json({ error } satisfies RouteError, { status: 429 });

export function demoRateLimit(env: Env): (op: Op, ctx: Ctx) => Promise<Response | null> {
  return async (op, ctx) => {
    const keys = { visitor: ctx.user, address: ctx.request.headers.get("CF-Connecting-IP") ?? "unknown" };
    const outcomes = await Promise.all(limitsFor(env, op).map(([limiter, by]) => limiter.limit({ key: keys[by] })));
    const day = env.DAILY_CAP.getByName("daily");
    if (outcomes.some(({ success }) => !success)) {
      await day.limited();
      return refuse("limit");
    }
    if (op !== "decide" && op !== "fill" && op !== "generate") return null;
    const caps = { decide: env.CAP_DECIDE, fill: env.CAP_FILL, generate: env.CAP_GENERATE };
    return (await day.take(op, capOf(caps[op]))) ? null : refuse("cap");
  };
}
