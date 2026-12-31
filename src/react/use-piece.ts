import { useEffect, useState } from "react";
import type { DrawAnswer, DrawRequest } from "../core";
import { saveText } from "./saved";
import { useLatest } from "./use-latest";
import { useSaved } from "./use-saved";

export type PieceRequest = Omit<DrawRequest, "op" | "timeZone">;
export type PieceDrawer = { ask: (request: PieceRequest, signal: AbortSignal) => Promise<DrawAnswer>; onError: (error: unknown) => void };
export type Piece = { html: string | null; onPass: () => void; onFail: (problems: string[]) => void };
type Settled = { key: string; html: string | null; asked: boolean };

export function usePiece(drawer: PieceDrawer, request: PieceRequest, wanted: boolean): Piece {
  const key = JSON.stringify(request);
  const kept = useSaved(key);
  const [settled, setSettled] = useState<Settled | null>(null);
  const latest = useLatest({ drawer, request });
  const { html, asked } = settled?.key === key ? settled : { html: kept, asked: false };
  const asks = wanted && html === null && !asked;
  useEffect(() => {
    if (!asks) return;
    const controller = new AbortController();
    const { signal } = controller;
    const settle = (answer: string | null) => { if (!signal.aborted) setSettled({ key, html: answer, asked: true }); };
    latest.current.drawer.ask(latest.current.request, signal).then((answer) => { settle(answer.html); }, (error: unknown) => {
      if (!signal.aborted) latest.current.drawer.onError(error);
      settle(null);
    });
    return () => { controller.abort(); };
  }, [asks, key, latest]);
  return {
    html,
    onPass: () => { if (asked && html !== null) saveText(key, html); },
    onFail: (problems) => {
      if (asked) drawer.onError(new Error(`The drawn piece did not pass the check. ${problems.join(" ")}`));
      setSettled({ key, html: null, asked });
    },
  };
}
