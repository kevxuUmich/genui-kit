import type { GenuiConfig, RouteRequest } from "../core";
import type { Bindings, Ctx, Identity } from "./bindings";
import { routeError } from "./errors";
import { guard } from "./guard";
import { createDecide } from "./ops/decide";
import { createFill } from "./ops/fill";
import { createObserve } from "./ops/observe";
import { defaultRateLimit } from "./rate-limit";
import { requestSchema } from "./schemas";
import { validateConfig } from "./validate";

const DEFAULT_MAX_TEXT = 2000;

function parse(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

function contextFor(request: Request, who: Identity, route: RouteRequest, headers: Headers, now: Date): Ctx {
  return {
    request,
    signal: request.signal,
    org: who.org,
    user: who.user,
    timeZone: route.op === "fill" ? route.timeZone : "UTC",
    now,
    key: route.op === "run" ? route.key : "",
    setHeader: (name, value) => { headers.set(name, value); },
  };
}

function withHeaders(response: Response, headers: Headers): Response {
  headers.forEach((value, name) => { response.headers.set(name, value); });
  return response;
}

function failure(error: unknown, op: string): Response {
  if (error instanceof Response) return error;
  const what = error instanceof Error ? `${error.name}: ${error.message}` : "a non-Error value";
  console.error(`genui-kit: the ${op} op failed with ${what}`);
  return routeError(500, "server");
}

export function createHandler(config: GenuiConfig, bindings: Bindings): (request: Request) => Promise<Response> {
  validateConfig(config, bindings);
  const schema = requestSchema(config, bindings.maxText ?? DEFAULT_MAX_TEXT);
  const fallbackLimit = defaultRateLimit();
  const decide = createDecide(config, bindings.classify);
  const observe = createObserve(bindings);
  const fill = createFill(config, bindings);
  return async (request) => {
    let op = "guard";
    try {
      const body = await guard(request, bindings.origins);
      if (body instanceof Response) return body;
      const who = await bindings.identify(request);
      if (!who) return routeError(401, "unauthorized");
      const parsed = schema.safeParse(parse(body));
      if (!parsed.success) return routeError(400, "bad_request");
      const route = parsed.data;
      op = route.op;
      const headers = new Headers();
      const ctx = contextFor(request, who, route, headers, bindings.now?.() ?? new Date());
      const limited = await (bindings.rateLimit ? bindings.rateLimit(route.op, ctx) : fallbackLimit(route.op, ctx));
      if (limited) return withHeaders(limited, headers);
      if (route.op === "decide") return withHeaders(await decide(route, ctx), headers);
      if (route.op === "observe") return withHeaders(await observe(route, ctx), headers);
      if (route.op === "fill") return withHeaders(fill(route, ctx), headers);
      return routeError(400, "bad_request");
    } catch (error) {
      return failure(error, op);
    }
  };
}
