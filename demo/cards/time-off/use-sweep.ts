import { useRef, useState, type PointerEvent } from "react";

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
  const live = useRef<Press | null>(null);
  const [press, setPress] = useState<Press | null>(null);
  const hold = (next: Press | null) => {
    live.current = next;
    setPress(next);
  };
  const onPointerDown: Handler = (event) => {
    if (live.current !== null || event.button !== 0 || !event.isPrimary) return;
    const day = dayAt(event);
    if (day === null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    hold({ anchor: day, over: day, pointer: event.pointerId, moved: false });
  };
  const onPointerMove: Handler = (event) => {
    const now = live.current;
    if (now?.pointer !== event.pointerId) return;
    const day = dayAt(event);
    if (day !== null && day !== now.over) hold({ ...now, over: day, moved: true });
  };
  const onPointerUp: Handler = (event) => {
    const now = live.current;
    if (now?.pointer !== event.pointerId) return;
    hold(null);
    const over = dayAt(event) ?? now.over;
    if (now.moved || over !== now.anchor) onSweep({ anchor: now.anchor, over });
    else onTap(now.anchor);
  };
  const onPointerCancel: Handler = (event) => {
    if (live.current?.pointer === event.pointerId) hold(null);
  };
  const cancel = () => {
    hold(null);
  };
  return { sweep: press?.moved ? { anchor: press.anchor, over: press.over } : null, cancel, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } };
}
