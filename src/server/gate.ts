import { uncertainRun, type Allowance, type GenuiConfig, type JsonObject, type JsonValue, type Reason, type RunRequest } from "../core";
import type { Bindings, Ctx, Identity } from "./bindings";
import { logFailure } from "./errors";
import { createRunner, DID_NOT_RUN, uncertain, type Settled } from "./ops/run";
import { permitWithin } from "./permit";
import { fieldsSchema, runKey } from "./schemas";
import { validateConfig } from "./validate";

export type GateCall = { tool: string; args: JsonObject; key: string; who: Identity; request: Request; timeZone: string; signal?: AbortSignal };
export type GateAnswer =
  | { status: "ran"; action: string; key: string; result: JsonValue; allowance: Allowance | null; undo: boolean }
  | { status: "ask"; action: string | null; reasons: Reason[] }
  | { status: "refused"; action: string }
  | { status: "failed"; action: string; key: string; error: string; mayHaveRun: boolean };
export type Gate = (call: GateCall) => Promise<GateAnswer>;

const BAD_KEY = "The action did not run. Give the call a key of 8 to 64 characters.";

function contextFor({ request, signal, who, timeZone, key }: GateCall, now: Date): Ctx {
  return { request, signal: signal ?? request.signal, org: who.org, user: who.user, timeZone, now, key, setHeader: () => undefined };
}

async function refusal(bindings: Bindings, action: string, ctx: Ctx): Promise<GateAnswer | null> {
  try {
    return !bindings.allowed || (await bindings.allowed(action, ctx)) ? null : { status: "refused", action };
  } catch (error) {
    logFailure(`the allowed binding for ${action}`, error);
    return { status: "ask", action, reasons: [] };
  }
}

function answerFor(action: string, key: string, undo: boolean, { outcome, under }: Settled): GateAnswer {
  if ("answer" in outcome) {
    const { answer } = outcome;
    if (answer.ok) return { status: "ran", action, key, result: answer.result, allowance: under, undo };
    if (answer.reasons) return { status: "ask", action, reasons: answer.reasons };
  }
  const mayHaveRun = uncertain(outcome);
  return { status: "failed", action, key, error: mayHaveRun ? uncertainRun.error : DID_NOT_RUN, mayHaveRun };
}

export function createGate(config: GenuiConfig, bindings: Bindings): Gate {
  validateConfig(config, bindings);
  const runner = createRunner(config, bindings);
  const byTool = new Map(Object.entries(config.actions).flatMap(([action, spec]) => (spec.tool === undefined ? [] : [[spec.tool, { action, spec }]])));
  return async (call) => {
    const found = byTool.get(call.tool);
    if (!found) return { status: "ask", action: null, reasons: [{ kind: "undescribed" }] };
    const { action, spec } = found;
    const { key, timeZone } = call;
    if (!runKey.safeParse(key).success) return { status: "failed", action, key, error: BAD_KEY, mayHaveRun: false };
    const ctx = contextFor(call, bindings.now?.() ?? new Date());
    const refused = await refusal(bindings, action, ctx);
    if (refused) return refused;
    const fields = fieldsSchema(spec).safeParse(call.args);
    if (!fields.success) {
      const names = new Set(fields.error.issues.flatMap(({ path }) => path.slice(0, 1).map(String)));
      return { status: "ask", action, reasons: [{ kind: "incomplete", fields: [...names] }] };
    }
    const request: RunRequest = { op: "run", action, fields: fields.data, key, text: "", timeZone };
    return answerFor(action, key, spec.undo === "binding", await runner(request, ctx, () => permitWithin(bindings, { spec, request, ctx })));
  };
}
