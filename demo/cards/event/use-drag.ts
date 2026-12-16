import { useState, type PointerEvent } from "react";

export type Drag<D> = { dx: number; dy: number; data: D };
type Press<D> = Drag<D> & { x: number; y: number; pointer: number; moving: boolean };
type Handler = (event: PointerEvent<HTMLElement>) => void;
export type DragHandlers = { onPointerMove: Handler; onPointerUp: Handler; onPointerCancel: Handler };

const THRESHOLD = 3;

export type DragState<D> = { drag: Drag<D> | null; begin: (event: PointerEvent<HTMLElement>, data: D) => void; cancel: () => void; handlers: DragHandlers };

export function useDrag<D>(onDrop: (drag: Drag<D>) => void): DragState<D> {
  const [press, setPress] = useState<Press<D> | null>(null);
  const travel = (event: PointerEvent<HTMLElement>, from: Press<D>) => ({ dx: event.clientX - from.x, dy: event.clientY - from.y });
  const begin = (event: PointerEvent<HTMLElement>, data: D) => {
    if (press !== null || event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setPress({ x: event.clientX, y: event.clientY, pointer: event.pointerId, moving: false, dx: 0, dy: 0, data });
  };
  const onPointerMove: Handler = (event) => {
    if (press?.pointer !== event.pointerId) return;
    const { dx, dy } = travel(event, press);
    if (press.moving || Math.hypot(dx, dy) >= THRESHOLD) setPress({ ...press, moving: true, dx, dy });
  };
  const onPointerUp: Handler = (event) => {
    if (press?.pointer !== event.pointerId) return;
    setPress(null);
    const { dx, dy } = travel(event, press);
    if (press.moving || Math.hypot(dx, dy) >= THRESHOLD) onDrop({ dx, dy, data: press.data });
  };
  const onPointerCancel: Handler = (event) => {
    if (press?.pointer === event.pointerId) setPress(null);
  };
  const cancel = () => { setPress(null); };
  return { drag: press?.moving ? { dx: press.dx, dy: press.dy, data: press.data } : null, begin, cancel, handlers: { onPointerMove, onPointerUp, onPointerCancel } };
}
