import { canonicalJson, partsFor, type DesignRequest, type DrawRequest, type GenuiConfig } from "../core";
import type { Bindings, Ctx } from "./bindings";
import { routeError } from "./errors";
import { jsonValue } from "./schemas";

const canonical = (value: object) => canonicalJson(jsonValue.parse(value));

export function toolAccess(config: GenuiConfig, bindings: Bindings) {
  const actions = new Map(Object.entries(config.actions).map(([id, spec]) => [spec.tool, id]));
  return async (request: DesignRequest | DrawRequest, ctx: Ctx): Promise<void> => {
    const { name, app } = request.tool;
    const action = actions.get(name);
    const denied = () => routeError(403, "forbidden");
    if (action !== undefined && bindings.allowed && !(await bindings.allowed(action, ctx))) throw denied();
    const spec = await bindings.resolveTool?.(name, ctx);
    if (!spec || spec.name !== name || spec.app !== app) throw denied();
    if (request.op === "design") {
      if (canonical(spec) !== canonical(request.tool)) throw denied();
      return;
    }
    const piece = request.piece;
    const field = Object.hasOwn(spec.fields, piece.name) ? spec.fields[piece.name] : undefined;
    if (!field?.items || !partsFor(field).includes("drawn") || field.label !== piece.label || canonical(field.items) !== canonical(piece.items)) throw denied();
  };
}
