import { canonicalJson, LRU, uncertainRun, uncertainStatus, type Account, type GenuiConfig, type RunAnswer, type RunRequest } from "../../core";
import type { Bindings, Ctx, RecordEntry } from "../bindings";
import { json, logFailure, routeError, RunNotStartedError } from "../errors";
import { fieldsSchema, jsonValue } from "../schemas";
import { accountOf } from "./account";

const DID_NOT_RUN = "The action did not run.";
type Outcome = { answer: RunAnswer; repair?: RecordEntry } | { response: Response; uncertain: boolean };
type Entry = { fingerprint: string; pending: Promise<Outcome> };
type Receipt = { fingerprint: string; outcome: Outcome };
type Act = Bindings["run"][string];
type Lookup = NonNullable<Bindings["reconcile"]>[string];

const succeeded = (outcome: Outcome) => "answer" in outcome && outcome.answer.ok;
const uncertain = (outcome: Outcome) => "answer" in outcome ? !outcome.answer.ok && outcome.answer.mayHaveRun === true : outcome.uncertain;
const reply = (outcome: Outcome) => "response" in outcome ? outcome.response.clone() : json(200, outcome.answer);
const conflict = (): Outcome => ({ response: routeError(409, "key_conflict"), uncertain: true });

async function act(request: RunRequest, ctx: Ctx, run: Act): Promise<Outcome> {
  try {
    return { answer: { ok: true, result: await run(request.fields, ctx) } };
  } catch (error) {
    if (error instanceof Response && error.status === 409) return conflict();
    if (error instanceof Response) return { response: error, uncertain: uncertainStatus(error.status) };
    if (error instanceof RunNotStartedError) return { answer: { ok: false, error: DID_NOT_RUN } };
    logFailure(`the run binding for ${request.action}`, error);
    return { answer: uncertainRun };
  }
}

async function reconcile(request: RunRequest, ctx: Ctx, lookup: Lookup): Promise<Outcome> {
  try {
    const found = await lookup(request.fields, ctx);
    if (found.status === "not_run") return { answer: { ok: false, error: DID_NOT_RUN, mayHaveRun: false } };
    if (found.status === "succeeded" && jsonValue.safeParse(found.result).success) return { answer: { ok: true, result: found.result } };
  } catch (error) {
    if (error instanceof Response && error.status === 409) return conflict();
    logFailure(`the reconcile binding for ${request.action}`, error);
  }
  return { answer: uncertainRun };
}

async function record(bindings: Bindings, entry: RecordEntry, ctx: Ctx): Promise<Outcome> {
  const answer = { ok: true as const, result: entry.result };
  try {
    await bindings.record?.(entry, ctx);
    return { answer };
  } catch (error) {
    logFailure(`the record binding for ${entry.action}`, error);
    return { answer, repair: entry };
  }
}

function log(bindings: Bindings, request: RunRequest, ctx: Ctx, account: Account | null, ok: boolean): void {
  try {
    bindings.log?.({ org: ctx.org, user: ctx.user, action: request.action, account: account?.id ?? null, key: request.key, ok });
  } catch (error) {
    logFailure("the log binding", error);
  }
}

async function attempt(bindings: Bindings, request: RunRequest, ctx: Ctx, run: Act, lookup?: Lookup): Promise<Outcome> {
  let account: Account | null = null;
  let outcome: Outcome;
  try {
    account = await accountOf(bindings, request.action, ctx);
    outcome = lookup ? await reconcile(request, ctx, lookup) : await act(request, ctx, run);
  } catch (error) {
    if (!(error instanceof Response)) throw error;
    outcome = { response: error, uncertain: lookup !== undefined };
  }
  if ("answer" in outcome && outcome.answer.ok && bindings.record) {
    const { action, text, fields } = request;
    outcome = await record(bindings, { action, text, fields, result: outcome.answer.result, at: ctx.now.toISOString() }, ctx);
  }
  log(bindings, request, ctx, account, succeeded(outcome));
  return outcome;
}

function resolveRun(bindings: Bindings, request: RunRequest, ctx: Ctx, run: Act, prior?: Outcome): Promise<Outcome> {
  if (prior && "answer" in prior && prior.repair) return record(bindings, prior.repair, ctx);
  if (prior && succeeded(prior)) return Promise.resolve(prior);
  if (!prior && !request.checkOnly) return attempt(bindings, request, ctx, run);
  const lookups = bindings.reconcile;
  const lookup = lookups && Object.hasOwn(lookups, request.action) ? lookups[request.action] : undefined;
  if (!lookup) return Promise.resolve(prior ?? { answer: uncertainRun });
  return attempt(bindings, request, ctx, run, lookup);
}

export function createRun(config: GenuiConfig, bindings: Bindings) {
  const running = new Map<string, Entry>();
  const settled = new LRU<string, Receipt>(1000);
  const schemas = new Map(Object.entries(config.actions).map(([id, spec]) => [id, fieldsSchema(spec)]));
  return async (request: RunRequest, ctx: Ctx): Promise<Response> => {
    if (bindings.allowed && !(await bindings.allowed(request.action, ctx))) return routeError(403, "forbidden");
    const run = Object.hasOwn(bindings.run, request.action) ? bindings.run[request.action] : undefined;
    if (!run || !schemas.get(request.action)?.safeParse(request.fields).success) return routeError(400, "bad_request");
    const id = canonicalJson([ctx.org, ctx.user, request.key]);
    const fingerprint = canonicalJson([request.action, request.text, request.fields]);
    const entry = running.get(id) ?? settled.get(id);
    if (entry && entry.fingerprint !== fingerprint) return routeError(409, "key_conflict");
    if (entry && "pending" in entry) return reply(await entry.pending);
    const pending = resolveRun(bindings, request, ctx, run, entry?.outcome);
    running.set(id, { fingerprint, pending });
    try {
      const outcome = await pending;
      if (succeeded(outcome) || uncertain(outcome)) settled.set(id, { fingerprint, outcome });
      else settled.delete(id);
      return reply(outcome);
    } finally {
      running.delete(id);
    }
  };
}
