import { useEffect, useState } from "react";
import { canonicalJson, drawnSpec, type DrawnSpec, type DrawnTool, type JsonObject } from "../core";
import { drawingProblems } from "./drawing/check";
import { newId } from "./id";
import { savedText, saveText } from "./saved";
import type { DrawTransport, OnError } from "./transport";
import { useLatest } from "./use-latest";

export type DrawingOptions = { transport: DrawTransport; facts?: JsonObject | null; timeZone?: string; onError?: OnError };
export type Drawing = { status: "drawing" | "ready" | "plain"; html: string; tool: DrawnTool; spec: DrawnSpec; values: JsonObject };
type Settled = { shape: string; html: string | null };
type Asked = { spec: DrawnSpec; values: JsonObject; transport: DrawTransport; signal: AbortSignal; messageId: string; timeZone: string };

const TRIES = 3;

async function drawn(shape: string, { spec, values, transport, ...o }: Asked): Promise<string | null> {
  let html = savedText(shape);
  let problems = html === null ? [] : drawingProblems(html, spec, values);
  for (let tries = 0; tries < TRIES && (html === null || problems.length > 0); tries += 1) {
    const previous = html === null ? {} : { previous: { html, problems } };
    ({ html } = await transport.draw({ tool: spec, ...previous }, o));
    if (o.signal.aborted) return null;
    problems = drawingProblems(html, spec, values);
  }
  if (html === null || problems.length > 0) return null;
  saveText(shape, html);
  return html;
}

export function useDrawing(tool: DrawnTool, fields: JsonObject, options: DrawingOptions): Drawing {
  const { facts = {}, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = options;
  const values = { ...facts, ...fields };
  const spec = drawnSpec(tool, { fields, facts: facts ?? {} });
  const shape = facts === null ? null : JSON.stringify(spec);
  const known = canonicalJson(facts);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [messageId] = useState(newId);
  const latest = useLatest({ ...options, spec, values, timeZone });
  useEffect(() => {
    if (shape === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    const asked = { ...latest.current, signal, messageId };
    drawn(shape, asked).catch((error: unknown) => {
      if (!signal.aborted) latest.current.onError?.("draw", error);
      return null;
    }).then((html) => {
      if (!signal.aborted) setSettled({ shape, html });
    }, () => undefined);
    return () => { controller.abort(); };
  }, [shape, known, messageId, latest]);
  const current = settled?.shape === shape ? settled : null;
  const status = current === null ? "drawing" : current.html === null ? "plain" : "ready";
  return { status, html: current?.html ?? "", tool, spec, values };
}
