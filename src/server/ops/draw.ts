import type { DrawAnswer, DrawRequest } from "../../core";
import type { Ctx, Drawer } from "../bindings";
import { json, routeError } from "../errors";

export function createDraw(draw: Drawer | undefined) {
  return async ({ tool, piece, look }: DrawRequest, ctx: Ctx): Promise<Response> => {
    if (!draw) return routeError(501, "unsupported");
    try {
      return json(200, { html: await draw({ tool, piece, look }, ctx) } satisfies DrawAnswer);
    } catch (error) {
      if (ctx.signal.aborted) return routeError(408, "server");
      throw error;
    }
  };
}
