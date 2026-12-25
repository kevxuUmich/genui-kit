import { canonicalJson, LRU, uncertainRun, uncertainStatus, type Account, type Allowance, type GenuiConfig, type RunAnswer, type RunRequest } from "../../core";
import type { Bindings, Ctx, RecordEntry } from "../bindings";
import { json, logFailure, routeError, RunNotStartedError } from "../errors";
import { own } from "../own";
import { permitAlone, type Permit } from "../permit";
import { fieldsSchema, jsonValue } from "../schemas";
import { accountOf } from "./account";

export const DID_NOT_RUN = "The action did not run.";
const NEEDS_CONFIRM = "This action needs a person to confirm it.";
type Outcome = { answer: RunAnswer; repair?: RecordEntry } | { response: Response; uncertain: boolean };
export type Settled = { outcome: Outcome; under: Allowance | null };
type Entry = { fingerprint: string; pending: Promise<Settled> };
type Receipt = Settled & { fingerprint: string };
type Act = Bindings["run"][string];
type Lookup = NonNullable<Bindings["reconcile"]>[string];
type Job = { bindings: Bindings; request: RunRequest; ctx: Ctx; run: Act; permit: () => Promise<Permit> };

const succeeded = (outcome: Outcome) => "answer" in outcome && outcome.answer.ok;
export const uncertain = (outcome: Outcome) => "answer" in outcome ? !outcome.answer.ok && outcome.answer.mayHaveRun === true : outcome.uncertain;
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

async function release(bindings: Bindings, key: string, ctx: Ctx): Promise<void> {
  try {
    await bindings.allowances?.release(key, ctx);
  } catch (error) {
    logFailure("the allowances binding", error);
  }
}

async function tried({ bindings, request, ctx, run }: Job, under: Allowance | null, lookup?: Lookup): Promise<Settled> {
  const outcome = await attempt(bindings, request, ctx, run, lookup);
  if (under && !succeeded(outcome) && !uncertain(outcome)) await release(bindings, request.key, ctx);
  return { outcome, under };
}

async function resolveRun(job: Job, prior?: Settled): Promise<Settled> {
  const { bindings, request, ctx, permit } = job;
  if (prior && "answer" in prior.outcome && prior.outcome.repair) return { ...prior, outcome: await record(bindings, prior.outcome.repair, ctx) };
  if (prior && succeeded(prior.outcome)) return prior;
  if (!prior && !request.checkOnly) {
    const permitted = await permit();
    if (permitted.act === "run") return tried(job, permitted.under);
    return { outcome: { answer: { ok: false, mayHaveRun: false, error: NEEDS_CONFIRM, reasons: permitted.reasons } }, under: null };
  }
  const lookup = own(bindings.reconcile, request.action);
  if (!lookup) return prior ?? { outcome: { answer: uncertainRun }, under: null };
  return tried(job, prior?.under ?? null, lookup);
}

export function createRunner(config: GenuiConfig, bindings: Bindings) {
  const running = new Map<string, Entry>();
  const settled = new LRU<string, Receipt>(1000);
  const schemas = new Map(Object.entries(config.actions).map(([id, spec]) => [id, fieldsSchema(spec)]));
  return async (request: RunRequest, ctx: Ctx, permit: Job["permit"]): Promise<Settled> => {
    const run = own(bindings.run, request.action);
    if (!run || !schemas.get(request.action)?.safeParse(request.fields).success) {
      return { outcome: { response: routeError(400, "bad_request"), uncertain: false }, under: null };
    }
    const id = canonicalJson([ctx.org, ctx.user, request.key]);
    const fingerprint = canonicalJson([request.action, request.text, request.fields]);
    const entry = running.get(id) ?? settled.get(id);
    if (entry && entry.fingerprint !== fingerprint) return { outcome: conflict(), under: null };
    if (entry && "pending" in entry) return entry.pending;
    const pending = resolveRun({ bindings, request, ctx, run, permit }, entry);
    running.set(id, { fingerprint, pending });
    try {
      const { outcome, under } = await pending;
      if (succeeded(outcome) || uncertain(outcome)) settled.set(id, { fingerprint, outcome, under });
      else settled.delete(id);
      return { outcome, under };
    } finally {
      running.delete(id);
    }
  };
}

export function createRun(config: GenuiConfig, bindings: Bindings) {
  const runner = createRunner(config, bindings);
  return async (request: RunRequest, ctx: Ctx): Promise<Response> => {
    if (bindings.allowed && !(await bindings.allowed(request.action, ctx))) return routeError(403, "forbidden");
    const call = { spec: own(config.actions, request.action), request, ctx };
    const permit = async (): Promise<Permit> => request.auto ? permitAlone(bindings, call) : { act: "run", under: null };
    return reply((await runner(request, ctx, permit)).outcome);
  };
}
