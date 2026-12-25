import { canonicalJson, checkAllowance, type Allowance, type AllowanceDraft, type AllowancesAnswer, type AllowancesRequest, type GenuiConfig, type GrantAnswer, type GrantRequest, type RevokeRequest } from "../../core";
import type { AllowanceStore, Ctx } from "../bindings";
import { json, routeError } from "../errors";

const scopeOf = ({ action, item, to }: AllowanceDraft) => canonicalJson([action, item?.id ?? null, to.map(({ id }) => id).sort()]);

export function createAllowances(config: GenuiConfig, store: AllowanceStore | undefined) {
  return async (request: AllowancesRequest | GrantRequest | RevokeRequest, ctx: Ctx): Promise<Response> => {
    if (!store) return routeError(501, "unsupported");
    if (request.op === "allowances") return json(200, { allowances: await store.list(ctx) } satisfies AllowancesAnswer);
    if (request.op === "revoke") {
      await store.remove(request.id, ctx);
      return json(200, { ok: true });
    }
    const draft = checkAllowance(config, request.allowance);
    if (!draft) return routeError(400, "bad_request");
    const allowance: Allowance = { ...draft, id: crypto.randomUUID(), grantedAt: ctx.now.toISOString() };
    const replaced = (await store.list(ctx)).filter((old) => scopeOf(old.allowance) === scopeOf(draft));
    for (const old of replaced) await store.remove(old.allowance.id, ctx);
    await store.save(allowance, ctx);
    return json(200, { allowance } satisfies GrantAnswer);
  };
}
