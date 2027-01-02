import { useEffect, useState } from "react";
import { drawnSpec, isJsonObject, type DesignAnswer, type DrawnSpec, type DrawnTool, type JsonObject, type JsonValue } from "../core";
import { cardData } from "../core/drawing";
import { designKey } from "../core/kit";
import { newId } from "./id";
import { discardLegacy, saveText } from "./saved";
import { TransportError, type DesignTransport, type DrawTransport, type OnError } from "./transport";
import { useLatest } from "./use-latest";
import type { PieceDrawer } from "./use-piece";
import { useSaved } from "./use-saved";

export type DrawnOptions = { available?: boolean; transport?: DesignTransport & Partial<DrawTransport>; facts?: JsonObject | null; timeZone?: string; onError?: OnError };
export type Drawn = { status: "drawing" | "ready" | "refreshing" | "unavailable"; answer: Pick<DesignAnswer, "parts" | "style"> | null; tool: DrawnTool; spec: DrawnSpec; values: JsonObject; drawer: PieceDrawer | null };
type Access = "allowed" | "unsure" | "denied";
type Settled = { key: string; answer: Drawn["answer"]; access: Access };
type Watch = { first: () => Promise<void>; check: (() => Promise<void>) | undefined; settle: (access: Access, error?: unknown) => void; signal: AbortSignal };

const refused = (error: unknown) => error instanceof TransportError && [401, 403, 404].includes(error.status);
const RECHECK_MS = 60_000;
const RETRY_MS = 2_000;

function watchAccess({ first, check, settle, signal }: Watch) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending = false;
  let attempt = first;
  let retry = first === check ? RETRY_MS : 0;
  const verify = async () => {
    clearTimeout(timer);
    pending = true;
    let wait = RECHECK_MS;
    try {
      await attempt();
      settle("allowed");
      retry = RETRY_MS;
    } catch (error) {
      settle(refused(error) ? "denied" : check ? "unsure" : "allowed", error);
      wait = retry;
      retry = Math.min(retry * 2 || RETRY_MS, RECHECK_MS);
    }
    pending = false;
    if (!check || signal.aborted) return;
    attempt = check;
    timer = setTimeout(recheck, wait);
  };
  const recheck = () => { if (check && !pending && !document.hidden) void verify(); };
  document.addEventListener("visibilitychange", recheck, { signal });
  window.addEventListener("online", recheck, { signal });
  signal.addEventListener("abort", () => { clearTimeout(timer); });
  void verify();
}

function useDesignKey(spec: DrawnSpec, available: boolean, loading: boolean) {
  const name = available ? JSON.stringify(spec) : null;
  const [started, setStarted] = useState(loading ? null : name);
  const key = loading && started !== name ? null : name;
  if (started !== key) setStarted(key);
  return key;
}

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
  const key = useDesignKey(spec, available, facts === null);
  const kept = answerIn(useSaved(designKey(spec)));
  const [settled, setSettled] = useState<Settled | null>(null);
  const [messageId] = useState(newId);
  const latest = useLatest({ ...options, spec, kept, timeZone });
  if (settled && settled.key !== key) setSettled(null);
  const current = settled?.key === key ? settled : null;
  const enabled = !!transport && (!kept || !!transport.checkTool) && current?.access !== "denied";
  useEffect(discardLegacy, []);
  useEffect(() => {
    if (!enabled || key === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    const { spec: asked, transport: by, kept: saved, timeZone: zone } = latest.current;
    if (!by) return;
    const request = { tool: asked };
    const context = { signal, messageId, timeZone: zone };
    let answer: Drawn["answer"] = saved;
    let access: Access | undefined;
    const settle: Watch["settle"] = (next, error) => {
      if (signal.aborted) return;
      setSettled({ key, answer: next === "denied" ? null : answer, access: next });
      if (error !== undefined && next !== access) latest.current.onError?.("design", error);
      access = next;
    };
    const check = by.checkTool && (async () => latest.current.transport?.checkTool?.(request, context));
    const design = async () => {
      const drawn = await by.design(request, context);
      if (drawn.complete && !signal.aborted) saveText(designKey(asked), JSON.stringify(drawn));
      answer = drawn;
    };
    watchAccess({ first: saved && check ? check : design, check, settle, signal });
    return () => { controller.abort(); };
  }, [enabled, key, messageId, latest]);
  const status = !available || current?.access === "denied" ? "unavailable" : key === null || (enabled && !current) ? "drawing" : facts === null || current?.access === "unsure" ? "refreshing" : "ready";
  const draw = transport?.draw?.bind(transport);
  const drawer: PieceDrawer | null = draw && key !== null && status === "ready" ? {
    ask: (request, signal) => draw(request, { signal, messageId, timeZone }),
    onError: (error) => {
      if (refused(error)) setSettled({ key, answer: null, access: "denied" });
      options.onError?.("draw", error);
    },
  } : null;
  const answer = transport && (status === "ready" || status === "refreshing") ? current?.answer ?? kept : null;
  return { status, answer, tool, ...cardData(tool, { fields, facts: facts ?? {} }), drawer };
}
