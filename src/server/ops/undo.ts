import type { UndoAnswer, UndoRequest } from "../../core";
import type { Bindings, Ctx } from "../bindings";
import { json, logFailure, routeError } from "../errors";
import { own } from "../own";

export function createUndo(bindings: Bindings) {
  return async ({ action, key }: UndoRequest, ctx: Ctx): Promise<Response> => {
    if (bindings.allowed && !(await bindings.allowed(action, ctx))) return routeError(403, "forbidden");
    const undo = own(bindings.undo, action);
    if (!undo) return routeError(501, "unsupported");
    try {
      await undo(key, ctx);
      return json(200, { ok: true } satisfies UndoAnswer);
    } catch (error) {
      if (error instanceof Response) throw error;
      logFailure(`the undo binding for ${action}`, error);
      return json(200, { ok: false, error: "The undo may not have finished. Check before you try again." } satisfies UndoAnswer);
    }
  };
}
