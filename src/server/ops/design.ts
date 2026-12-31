import { kitParts, type DesignAnswer, type DesignRequest } from "../../core";
import type { Bindings, Ctx } from "../bindings";
import { failureLog, json, routeError } from "../errors";
import { pickInput } from "../pick-input";

export function createDesign({ pick, style, draw }: Pick<Bindings, "pick" | "style" | "draw">) {
  const log = failureLog();
  const attempt = async <T>(what: string, ctx: Ctx, call: () => Promise<T | null>): Promise<T | null> => {
    try {
      return await call();
    } catch (error) {
      if (error instanceof Response) throw error;
      if (!ctx.signal.aborted) log(what, error);
      return null;
    }
  };
  return async ({ tool }: DesignRequest, ctx: Ctx): Promise<Response> => {
    if (!pick && !style) return routeError(501, "unsupported");
    const input = pickInput(tool, draw !== undefined);
    const picks = pick && input.questions.length > 0 ? await attempt("the picker", ctx, () => pick(input, ctx)) : {};
    const parts = kitParts(tool, Object.fromEntries(Object.entries(picks ?? {}).filter(([, part]) => draw || part !== "drawn")));
    const look = style && !ctx.signal.aborted ? await attempt("the styler", ctx, () => style({ tool, parts }, ctx)) : {};
    if (ctx.signal.aborted) return routeError(408, "server");
    return json(200, { parts, style: look ?? {}, complete: picks !== null && look !== null } satisfies DesignAnswer);
  };
}
