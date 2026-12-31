import type { ReactElement } from "react";
import type { JsonObject } from "../core";
import { LOCKED } from "./drawing/check";
import type { Drawing } from "./use-drawing";
import { useDrawnFrame } from "./use-drawn-frame";

type DrawingFrameProps = { drawing: Drawing; title: string; onChange: (patch: JsonObject) => void; className?: string };

export function DrawingFrame({ drawing, title, onChange, className }: DrawingFrameProps): ReactElement {
  const frame = useDrawnFrame(drawing, onChange);
  return <iframe ref={frame} title={title} className={className} sandbox={LOCKED} />;
}
