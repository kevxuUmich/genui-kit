import { useEffect, useRef, useState } from "react";
import type { Part, View, ViewLine } from "../core";
import { newId } from "./id";
import { TransportError, type OnError, type ViewRequest, type ViewTransport } from "./transport";
import { useLatest } from "./use-latest";

export type Generated = {
  id: string;
  text: string;
  title: string;
  lead: string;
  parts: Part[];
  status: "building" | "done" | "none" | "cut";
  error: string | null;
};
export type GeneratedOptions = { transport: ViewTransport; timeZone?: string; onError?: OnError };
export type GeneratedViews = {
  views: Generated[];
  generate: (text: string, previous?: View) => string;
  retry: (id: string) => void;
};

const started = (id: string, text: string): Generated => ({ id, text, title: "", lead: "", parts: [], status: "building", error: null });

function added(view: Generated, line: ViewLine): Generated {
  if ("title" in line) return { ...view, title: line.title };
  if ("lead" in line) return { ...view, lead: line.lead };
  if ("part" in line) return { ...view, parts: [...view.parts, line.part] };
  return { ...view, status: line.end };
}

export function useGenerated(options: GeneratedOptions): GeneratedViews {
  const latest = useLatest(options);
  const [views, setViews] = useState<Generated[]>([]);
  const requests = useRef(new Map<string, ViewRequest>());
  const building = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const live = building.current;
    return () => {
      for (const controller of live.values()) controller.abort();
      live.clear();
    };
  }, []);

  const change = (id: string, next: (view: Generated) => Generated) => {
    setViews((list) => list.map((view) => (view.id === id ? next(view) : view)));
  };

  async function build(id: string, request: ViewRequest): Promise<void> {
    const { transport, onError, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = latest.current;
    const controller = new AbortController();
    const { signal } = controller;
    building.current.set(id, controller);
    let error: string | null = null;
    try {
      for await (const line of transport.generate(request, { signal, messageId: id, timeZone })) {
        if (signal.aborted) return;
        change(id, (view) => added(view, line));
      }
    } catch (failure) {
      if (signal.aborted) return;
      error = failure instanceof TransportError ? failure.code : "unknown";
      onError?.("generate", failure);
    }
    if (signal.aborted) return;
    building.current.delete(id);
    change(id, (view) => (view.status === "building" ? { ...view, status: "cut", error } : view));
  }

  return {
    views,
    generate: (text, previous) => {
      const id = newId();
      const request = previous ? { text, previous } : { text };
      requests.current.set(id, request);
      setViews((list) => [...list, started(id, text)]);
      void build(id, request);
      return id;
    },
    retry: (id) => {
      const request = requests.current.get(id);
      if (!request || building.current.has(id)) return;
      change(id, ({ text }) => started(id, text));
      void build(id, request);
    },
  };
}
