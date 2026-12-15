import type { ObserveRequest } from "../../core";
import type { Bindings, Ctx } from "../bindings";

export function createObserve(bindings: Bindings) {
  return async (request: ObserveRequest, ctx: Ctx): Promise<Response> => {
    await bindings.observe?.(request.event, ctx);
    return new Response(null, { status: 204 });
  };
}
