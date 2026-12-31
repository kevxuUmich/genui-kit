import { useEffect, useState } from "react";
import { drawnSpec, isJsonObject, type DesignAnswer, type DrawnSpec, type DrawnTool, type JsonObject, type JsonValue } from "../core";
import { cardData } from "../core/drawing";
import { newId } from "./id";
import { discardLegacy, saveText } from "./saved";
import { TransportError, type DesignTransport, type DrawTransport, type OnError } from "./transport";
import { useLatest } from "./use-latest";
import type { PieceDrawer } from "./use-piece";
import { useSaved } from "./use-saved";

export type DrawnOptions = { available?: boolean; transport?: DesignTransport & Partial<DrawTransport>; facts?: JsonObject | null; timeZone?: string; onError?: OnError };
export type Drawn = { status: "drawing" | "ready" | "unavailable"; answer: Pick<DesignAnswer, "parts" | "style"> | null; tool: DrawnTool; spec: DrawnSpec; values: JsonObject; drawer: PieceDrawer | null };
type Settled = { key: string; answer: Drawn["answer"]; denied: boolean };

const refused = (error: unknown) => error instanceof TransportError && [401, 403, 404].includes(error.status);

function answerIn(text: string | null): Drawn["answer"] {
  try {
    const value = JSON.parse(text ?? "null") as JsonValue;
    return isJsonObject(value) && isJsonObject(value["parts"]) && isJsonObject(value["style"]) ? { parts: value["parts"] as Record<string, string>, style: value["style"] } : null;
  } catch {
    return null;
  }
}

export function useDrawnCard(tool: DrawnTool, fields: JsonObject, options: DrawnOptions = {}): Drawn {
  const { available = true, transport, facts = {}, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = options;
  const spec = drawnSpec(tool);
  const key = available && facts !== null ? JSON.stringify(spec) : null;
  const kept = answerIn(useSaved(transport ? key : null));
  const [settled, setSettled] = useState<Settled | null>(null);
  const [messageId] = useState(newId);
  const latest = useLatest({ ...options, spec, kept, timeZone });
  if (settled && settled.key !== key) setSettled(null);
  const current = settled?.key === key ? settled : null;
  const asks = key !== null && transport !== undefined && (kept === null || !!transport.checkTool) && current === null;
  useEffect(discardLegacy, []);
  useEffect(() => {
    if (!asks) return;
    const controller = new AbortController();
    const { signal } = controller;
    const { spec: asked, transport: by, kept: saved, timeZone: zone } = latest.current;
    if (!by) return;
    const request = { tool: asked };
    const context = { signal, messageId, timeZone: zone };
    const result = saved && by.checkTool
      ? by.checkTool(request, context).then(() => ({ ...saved, complete: false }))
      : by.design(request, context);
    result.then((answer) => {
      if (signal.aborted) return;
      if (answer.complete) saveText(key, JSON.stringify(answer));
      setSettled({ key, answer, denied: false });
    }, (error: unknown) => {
      if (signal.aborted) return;
      setSettled({ key, answer: null, denied: !!by.checkTool || refused(error) });
      latest.current.onError?.("design", error);
    });
    return () => { controller.abort(); };
  }, [asks, key, messageId, latest]);
  const status = !available || current?.denied ? "unavailable" : key === null || asks ? "drawing" : "ready";
  const draw = transport?.draw?.bind(transport);
  const drawer: PieceDrawer | null = draw && key !== null && status === "ready" ? {
    ask: (request, signal) => draw(request, { signal, messageId, timeZone }),
    onError: (error) => {
      if (refused(error)) setSettled({ key, answer: null, denied: true });
      options.onError?.("draw", error);
    },
  } : null;
  return { status, answer: transport && status === "ready" ? current?.answer ?? kept : null, tool, ...cardData(tool, { fields, facts: facts ?? {} }), drawer };
}
