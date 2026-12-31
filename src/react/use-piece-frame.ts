import { useLayoutEffect, useRef, type RefObject } from "react";
import { canonicalJson, type JsonValue } from "../core";
import { pieceProblems } from "./drawing/check";
import { openPage, type Shape } from "./drawing/page";
import { useLatest } from "./use-latest";
import type { Piece } from "./use-piece";

type Shown = Omit<Piece, "html"> & { html: string; shape: Shape; value: JsonValue | undefined };

export function usePieceFrame({ html, shape, value, onPass, onFail }: Shown): RefObject<HTMLIFrameElement | null> {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useLatest({ shape, value, onPass, onFail });
  const drawn = JSON.stringify(shape);
  const filled = canonicalJson(value ?? null);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const live = latest.current;
    const problems = pieceProblems(html, live.shape, live.value);
    if (problems.length > 0) {
      live.onFail(problems);
      return;
    }
    live.onPass();
    const { doc: { body } } = openPage(element, html, live.shape, live.value);
    const fit = () => { element.style.height = `${String(Math.ceil(body.getBoundingClientRect().height))}px`; };
    fit();
    const sizes = new ResizeObserver(fit);
    sizes.observe(body);
    return () => { sizes.disconnect(); };
  }, [html, drawn, filled, latest]);
  return frame;
}
