import type { GenuiConfig, RouteRequest } from "../core";
import type { Bindings, Ctx, Identity } from "./bindings";
import { logFailure, routeError } from "./errors";
import { guard } from "./guard";
import { createAllowances } from "./ops/allowances";
import { createContext } from "./ops/context";
import { createDecide } from "./ops/decide";
import { createDesign } from "./ops/design";
import { createDraw } from "./ops/draw";
import { createFill } from "./ops/fill";
import { createGenerate } from "./ops/generate";
import { createObserve } from "./ops/observe";
import { createRun } from "./ops/run";
import { createUndo } from "./ops/undo";
import { defaultRateLimit } from "./rate-limit";
import { requestSchema } from "./schemas";
import { toolAccess } from "./tool-access";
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
    timeZone: route.timeZone,
    now,
    key: "key" in route ? route.key : "",
    setHeader: (name, value) => { headers.set(name, value); },
  };
}

function withHeaders(response: Response, headers: Headers): Response {
  headers.forEach((value, name) => { response.headers.set(name, value); });
  return response;
}

function failure(error: unknown, op: string): Response {
  if (error instanceof Response) return error;
  logFailure(`the ${op} op`, error);
  return routeError(500, "server");
}

function createAnswer(config: GenuiConfig, bindings: Bindings): (route: RouteRequest, ctx: Ctx) => Promise<Response> {
  const decide = createDecide(config, bindings.classify);
  const observe = createObserve(bindings);
  const fill = createFill(config, bindings);
  const context = createContext(bindings);
  const run = createRun(config, bindings);
  const generate = createGenerate(bindings.generate);
  const verify = toolAccess(config, bindings);
  const design = createDesign(bindings);
  const draw = createDraw(bindings.draw);
  const allowances = createAllowances(config, bindings.allowances);
  const undo = createUndo(bindings);
  return async (route, ctx) => {
    switch (route.op) {
      case "decide":
        return decide(route, ctx);
      case "fill":
        return fill(route, ctx);
      case "context":
        return context(route, ctx);
      case "run":
        return run(route, ctx);
      case "observe":
        return observe(route, ctx);
      case "generate":
        return generate(route, ctx);
      case "design":
        if (route.checkOnly || bindings.pick || bindings.style) await verify(route, ctx);
        if (route.checkOnly) return new Response(null, { status: 204 });
        return design(route, ctx);
      case "draw":
        if (bindings.draw) await verify(route, ctx);
        return draw(route, ctx);
      case "allowances":
      case "grant":
      case "revoke":
        return allowances(route, ctx);
      case "undo":
        return undo(route, ctx);
    }
  };
}

export function createHandler(config: GenuiConfig, bindings: Bindings): (request: Request) => Promise<Response> {
  validateConfig(config, bindings);
  const schema = requestSchema(config, bindings.maxText ?? DEFAULT_MAX_TEXT);
  const fallbackLimit = defaultRateLimit();
  const answer = createAnswer(config, bindings);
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
      const operation = route.op === "design" && route.checkOnly ? "checkTool" : route.op;
      const limited = await (bindings.rateLimit ? bindings.rateLimit(route.op, ctx) : fallbackLimit(operation, ctx));
      if (limited) return withHeaders(limited, headers);
      return withHeaders(await answer(route, ctx), headers);
    } catch (error) {
      return failure(error, op);
    }
  };
}
