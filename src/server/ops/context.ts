import type { ContextAnswer, ContextRequest, JsonValue } from "../../core";
import type { Bindings, Ctx } from "../bindings";
import { json, logFailure } from "../errors";
import { ANSWER_MS, clockOf, createMemo } from "../memo";
import { accountOf } from "./account";

export function createContext(bindings: Bindings) {
  const memo = createMemo<JsonValue>(500, ANSWER_MS, clockOf(bindings));

  async function contextOf(request: ContextRequest, ctx: Ctx): Promise<JsonValue | null> {
    const { action, query } = request;
    const bound = bindings.context && Object.hasOwn(bindings.context, action) ? bindings.context[action] : undefined;
    if (query === null || !bound) return null;
    try {
      return await memo([ctx.org, ctx.user, action, query], ctx.signal, () => bound(query, ctx));
    } catch (error) {
      if (error instanceof Response) throw error;
      if (!ctx.signal.aborted) logFailure(`the context binding for ${action}`, error);
      return null;
    }
  }

  return async (request: ContextRequest, ctx: Ctx): Promise<Response> => {
    const [context, account] = await Promise.all([contextOf(request, ctx), accountOf(bindings, request.action, ctx)]);
    return json(200, { context, account } satisfies ContextAnswer);
  };
}
