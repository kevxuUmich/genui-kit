import { useEffect, useState } from "react";
import { drawnSpec, isJsonObject, type DesignAnswer, type DrawnSpec, type DrawnTool, type JsonObject, type JsonValue } from "../core";
import { newId } from "./id";
import { saveText } from "./saved";
import type { DesignTransport, DrawTransport, OnError } from "./transport";
import { useLatest } from "./use-latest";
import type { PieceDrawer } from "./use-piece";
import { useSaved } from "./use-saved";

export type DrawnOptions = { transport?: DesignTransport & Partial<DrawTransport>; facts?: JsonObject | null; timeZone?: string; onError?: OnError };
export type Drawn = { status: "drawing" | "ready"; answer: Pick<DesignAnswer, "parts" | "style"> | null; tool: DrawnTool; spec: DrawnSpec; values: JsonObject; drawer: PieceDrawer | null };
type Settled = { key: string; tool: string; answer: Drawn["answer"] };

function answerIn(text: string | null): Drawn["answer"] {
  try {
    const value = JSON.parse(text ?? "null") as JsonValue;
    return isJsonObject(value) && isJsonObject(value["parts"]) && isJsonObject(value["style"]) ? { parts: value["parts"] as Record<string, string>, style: value["style"] } : null;
  } catch {
    return null;
  }
}

export function useDrawnCard(tool: DrawnTool, fields: JsonObject, options: DrawnOptions = {}): Drawn {
  const { transport, facts = {}, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = options;
  const spec = drawnSpec(tool, { fields, facts: facts ?? {} });
  const key = facts === null ? null : JSON.stringify(spec);
  const kept = answerIn(useSaved(key));
  const [settled, setSettled] = useState<Settled | null>(null);
  const [messageId] = useState(newId);
  const latest = useLatest({ ...options, spec, timeZone });
  if (key !== null && kept !== null && settled?.key !== key) setSettled({ key, tool: tool.name, answer: kept });
  const asks = key !== null && transport !== undefined && kept === null && settled?.key !== key;
  useEffect(() => {
    if (!asks) return;
    const controller = new AbortController();
    const { signal } = controller;
    const { spec: asked, transport: by, timeZone: zone } = latest.current;
    const settle = (answer: Drawn["answer"]) => { if (!signal.aborted) setSettled({ key, tool: asked.name, answer }); };
    by?.design({ tool: asked }, { signal, messageId, timeZone: zone }).then((answer) => {
      if (answer.complete) saveText(key, JSON.stringify(answer));
      settle(answer);
    }, (error: unknown) => {
      if (!signal.aborted) latest.current.onError?.("design", error);
      settle(null);
    });
    return () => { controller.abort(); };
  }, [asks, key, messageId, latest]);
  const last = settled?.tool === tool.name ? settled : null;
  const ready = key !== null && (transport === undefined || last !== null);
  const draw = transport?.draw?.bind(transport);
  const drawer = draw ? { ask: (request, signal) => draw(request, { signal, messageId, timeZone }), onError: (error) => { options.onError?.("draw", error); } } satisfies PieceDrawer : null;
  return { status: ready ? "ready" : "drawing", answer: last?.answer ?? null, tool, spec, values: { ...facts, ...fields }, drawer };
}
