import { LRU, type Account, type GenuiConfig, type JsonObject, type JsonValue, type RunAnswer, type RunRequest } from "../../core";
import type { Bindings, Ctx } from "../bindings";
import { json, logFailure, routeError } from "../errors";
import { fieldsSchema } from "../schemas";
import { accountOf } from "./account";

const DID_NOT_RUN = "The action did not run.";
type Outcome = { answer: RunAnswer } | { response: Response };
type Act = (fields: JsonObject, ctx: Ctx) => Promise<JsonValue>;

const succeeded = (outcome: Outcome) => "answer" in outcome && outcome.answer.ok;

async function act(request: RunRequest, ctx: Ctx, run: Act): Promise<Outcome> {
  try {
    return { answer: { ok: true, result: await run(request.fields, ctx) } };
  } catch (error) {
    if (error instanceof Response) return { response: error };
    logFailure(`the run binding for ${request.action}`, error);
    return { answer: { ok: false, error: DID_NOT_RUN } };
  }
}

async function record(bindings: Bindings, request: RunRequest, ctx: Ctx, result: JsonValue): Promise<void> {
  if (!bindings.record) return;
  const { action, text, fields } = request;
  try {
    await bindings.record({ action, text, fields, result, at: ctx.now.toISOString() }, ctx);
  } catch (error) {
    logFailure(`the record binding for ${action}`, error);
  }
}

function log(bindings: Bindings, request: RunRequest, ctx: Ctx, account: Account | null, ok: boolean): void {
  try {
    bindings.log?.({ org: ctx.org, user: ctx.user, action: request.action, account: account?.id ?? null, key: request.key, ok });
  } catch (error) {
    logFailure("the log binding", error);
  }
}

async function attempt(bindings: Bindings, request: RunRequest, ctx: Ctx, run: Act): Promise<Outcome> {
  let account: Account | null = null;
  let outcome: Outcome;
  try {
    account = await accountOf(bindings, request.action, ctx);
    outcome = await act(request, ctx, run);
  } catch (error) {
    if (!(error instanceof Response)) throw error;
    outcome = { response: error };
  }
  if ("answer" in outcome && outcome.answer.ok) await record(bindings, request, ctx, outcome.answer.result);
  log(bindings, request, ctx, account, succeeded(outcome));
  return outcome;
}

export function createRun(config: GenuiConfig, bindings: Bindings) {
  const started = new LRU<string, Promise<Outcome>>(1000);
  const schemas = new Map(Object.entries(config.actions).map(([id, spec]) => [id, fieldsSchema(spec)]));
  return async (request: RunRequest, ctx: Ctx): Promise<Response> => {
    if (bindings.allowed && !(await bindings.allowed(request.action, ctx))) return routeError(403, "forbidden");
    const run = Object.hasOwn(bindings.run, request.action) ? bindings.run[request.action] : undefined;
    if (!run || !schemas.get(request.action)?.safeParse(request.fields).success) return routeError(400, "bad_request");
    const id = [ctx.org, ctx.user, request.key].join("\u0000");
    let pending = started.get(id);
    if (!pending) {
      pending = attempt(bindings, request, ctx, run).then(
        (outcome) => {
          if (!succeeded(outcome)) started.delete(id);
          return outcome;
        },
        (error: unknown) => {
          started.delete(id);
          throw error;
        },
      );
      started.set(id, pending);
    }
    const outcome = await pending;
    return "response" in outcome ? outcome.response.clone() : json(200, outcome.answer);
  };
}
