import type { DrawRequest, JsonObject } from "@kevinxu-cmd/genui-kit";
import { FieldPreview, type DrawTransport } from "@kevinxu-cmd/genui-kit/react";
import { useState, type ReactElement } from "react";
import { DrawingFrame } from "../../../src/react/drawing-frame";
import { useDrawing } from "../../../src/react/use-drawing";
import { rooms } from "./drawn";
import drawing from "./drawing.json";

declare global {
  interface Window {
    drawings?: string[];
    asked: Pick<DrawRequest, "tool" | "previous">[];
  }
}

const RATE = 45;
window.asked = [];
const transport: DrawTransport = {
  draw(request) {
    window.asked.push(request);
    const html = window.drawings ? window.drawings.shift() : drawing.html;
    return html === undefined ? Promise.reject(new Error("There are no more drawings.")) : Promise.resolve({ html });
  },
};

export function DrawnHarness({ request }: { request: "first" | "next" }): ReactElement {
  const { tool, [request]: asked } = rooms;
  const [fields, setFields] = useState<JsonObject>(asked.fields);
  const card = useDrawing(tool, fields, { transport, facts: { ...asked.facts, cost: `$${String(RATE * Number(fields.hours))}` } });
  return (
    <main data-status={card.status}>
      {card.status === "ready"
        ? <DrawingFrame className="drawn" drawing={card} title="Book a room" onChange={(patch) => { setFields((before) => ({ ...before, ...patch })); }} />
        : <FieldPreview toolName={tool.name} schema={tool.schema} args={card.values} />}
      <pre data-testid="fields">{JSON.stringify(fields, null, 2)}</pre>
    </main>
  );
}
