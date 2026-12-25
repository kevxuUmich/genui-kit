import { checkEffects, effectsOf, fits, judge, type ActionSpec, type Allowance, type AllowanceStatus, type Effects, type Reason, type RunRequest } from "../core";
import type { AllowanceStore, Bindings, Ctx } from "./bindings";
import { logFailure } from "./errors";
import { own } from "./own";

export type Permit = { act: "run"; under: Allowance | null } | { act: "ask"; reasons: Reason[] };
type Call = { spec: ActionSpec | undefined; request: RunRequest; ctx: Ctx };

async function effectsFor(bindings: Bindings, { spec, request, ctx }: Call): Promise<Effects | null> {
  const { action, fields } = request;
  const bound = own(bindings.effects, action);
  if (!bound) return effectsOf(spec, fields);
  try {
    return checkEffects(await bound(fields, ctx));
  } catch (error) {
    logFailure(`the effects binding for ${action}`, error);
    return null;
  }
}

function verdictOn({ spec, request }: Call, effects: Effects | null, allowances: Allowance[]): Permit {
  return judge({ spec, action: request.action, fields: request.fields, effects, allowances });
}

export async function permitAlone(bindings: Bindings, call: Call): Promise<Permit> {
  return verdictOn(call, await effectsFor(bindings, call), []);
}

function roomFirst(statuses: AllowanceStatus[], amount: number): Allowance[] {
  const hasRoom = ({ allowance, used }: AllowanceStatus) => fits(allowance, used, amount) === "held";
  return [...statuses.filter(hasRoom), ...statuses.filter((status) => !hasRoom(status))].map(({ allowance }) => allowance);
}

async function permitUnder(store: AllowanceStore, call: Call, effects: Effects | null, usual: Reason[]): Promise<Permit> {
  const { request: { key }, ctx } = call;
  const amount = effects?.money?.amount ?? 0;
  let allowances = roomFirst(await store.list(ctx), amount);
  for (;;) {
    const verdict = verdictOn(call, effects, allowances);
    if (verdict.act === "ask" || verdict.under === null) return verdict;
    const { under } = verdict;
    const reserved = await store.reserve({ allowance: under, key, amount, at: ctx.now.toISOString() }, ctx);
    if (reserved === "held") return verdict;
    if (reserved !== "gone") return { act: "ask", reasons: [{ kind: "over_limit", by: reserved, allowance: under }, ...usual] };
    allowances = allowances.filter(({ id }) => id !== under.id);
  }
}

export async function permitWithin(bindings: Bindings, call: Call): Promise<Permit> {
  const effects = await effectsFor(bindings, call);
  const alone = verdictOn(call, effects, []);
  if (alone.act === "run" || !bindings.allowances) return alone;
  try {
    return await permitUnder(bindings.allowances, call, effects, alone.reasons);
  } catch (error) {
    logFailure("the allowances binding", error);
    return alone;
  }
}
