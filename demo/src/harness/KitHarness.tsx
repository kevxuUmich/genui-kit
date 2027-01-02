import type { DesignAnswer, DesignRequest, DrawRequest, JsonObject, KitLook } from "@kevinxu-cmd/genui-kit";
import { DrawnCard, fetchTransport, FieldPreview, useDrawnCard, type DesignTransport, type DrawTransport } from "@kevinxu-cmd/genui-kit/react";
import { useState, type ReactElement } from "react";
import "../../../src/react/kit/kit.css";
import { access, everything, later, membership, rooms } from "./drawn";

declare global {
  interface Window {
    designs?: DesignAnswer[];
    designed: Pick<DesignRequest, "tool">[];
    pieces?: string[];
    pieced: Omit<DrawRequest, "op" | "timeZone">[];
    errors: string[];
  }
}

const RATE = 45;
const REQUESTS = { access, add: membership("add"), remove: membership("remove"), first: { tool: rooms.tool, values: rooms.first }, next: { tool: rooms.tool, values: rooms.next }, everything, later };
window.designed = [];
window.pieced = [];
window.errors = [];
const transport: DesignTransport & DrawTransport = {
  design(request) {
    window.designed.push(request);
    const design = window.designs?.shift();
    return design ? Promise.resolve(design) : Promise.reject(new Error("There are no more designs."));
  },
  draw(request) {
    window.pieced.push(request);
    const html = window.pieces?.shift();
    return html === undefined ? Promise.reject(new Error("There are no more pieces.")) : Promise.resolve({ html });
  },
};

export function KitHarness({ params }: { params: URLSearchParams }): ReactElement {
  const { tool, values } = REQUESTS[params.get("kit") as keyof typeof REQUESTS];
  const [fields, setFields] = useState<JsonObject>(values.fields);
  const [pending, setPending] = useState(false);
  const facts = pending ? null : { ...values.facts, ...("cost" in (values.facts ?? {}) ? { cost: `$${String(RATE * Number(fields["hours"]))}` } : {}) };
  function change(patch: JsonObject) {
    setFields((before) => ({ ...before, ...patch }));
    if (params.has("refresh")) setPending(true);
  }
  const source = params.has("http") ? fetchTransport("/api/genui") : params.has("models") ? transport : undefined;
  const card = useDrawnCard(tool, fields, { facts, onError: (op, error) => { window.errors.push(`${op}: ${String(error)}`); }, ...(source ? { transport: source } : {}) });
  const look = JSON.parse(params.get("look") ?? "{}") as Partial<KitLook>;
  if (card.status === "unavailable") return <main data-status={card.status}>Tool unavailable</main>;
  return (
    <main data-status={card.status}>
      {card.status === "drawing"
        ? <FieldPreview toolName={tool.name} schema={tool.schema} args={fields} />
        : <DrawnCard card={card} title="Review" look={look} onChange={change} />}
      {pending && <button type="button" onClick={() => { setPending(false); }}>Finish lookup</button>}
      <pre data-testid="fields">{JSON.stringify(fields, null, 2)}</pre>
    </main>
  );
}
