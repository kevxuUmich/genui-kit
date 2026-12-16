import { useState, type PointerEvent } from "react";

export type Sweep = { anchor: string; over: string };
type Press = Sweep & { pointer: number; moved: boolean };
type Handler = (event: PointerEvent<HTMLElement>) => void;
export type SweepHandlers = { onPointerDown: Handler; onPointerMove: Handler; onPointerUp: Handler; onPointerCancel: Handler };
export type SweepState = { sweep: Sweep | null; cancel: () => void; handlers: SweepHandlers };

function dayAt(event: PointerEvent<HTMLElement>): string | null {
  const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-day]");
  if (!cell || !event.currentTarget.contains(cell) || cell.getAttribute("aria-disabled") === "true") return null;
  return cell.dataset.day ?? null;
}

export function useSweep(onSweep: (sweep: Sweep) => void, onTap: (day: string) => void): SweepState {
  const [press, setPress] = useState<Press | null>(null);
  const onPointerDown: Handler = (event) => {
    if (press !== null || event.button !== 0 || !event.isPrimary) return;
    const day = dayAt(event);
    if (day === null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setPress({ anchor: day, over: day, pointer: event.pointerId, moved: false });
  };
  const onPointerMove: Handler = (event) => {
    if (press?.pointer !== event.pointerId) return;
    const day = dayAt(event);
    if (day !== null && day !== press.over) setPress({ ...press, over: day, moved: true });
  };
  const onPointerUp: Handler = (event) => {
    if (press?.pointer !== event.pointerId) return;
    setPress(null);
    if (press.moved) onSweep({ anchor: press.anchor, over: press.over });
    else onTap(press.anchor);
  };
  const onPointerCancel: Handler = (event) => {
    if (press?.pointer === event.pointerId) setPress(null);
  };
  const cancel = () => {
    setPress(null);
  };
  return { sweep: press?.moved ? { anchor: press.anchor, over: press.over } : null, cancel, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } };
}
