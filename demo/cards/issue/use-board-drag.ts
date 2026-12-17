import { useEffect, useLayoutEffect, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { EASE, FLIP_MS, LIFT_SCALE, SETTLE_MS, edgeScroll, lifted, tilt, type Place } from "./logic";

export type Lift = { x: number; y: number; width: number; height: number; tilt: number; target: Place };
type Point = { x: number; y: number };
type Press = Point & { pointer: number; grabX: number; grabY: number; width: number; height: number; lifted: boolean };
type Lane = { status: string; left: number; right: number; mids: number[] };
type Handler = (event: PointerEvent<HTMLElement>) => void;

export type BoardDragOptions = {
  frame: RefObject<HTMLElement | null>;
  lanes: RefObject<HTMLElement | null>;
  home: Place;
  commit: (place: Place) => void;
  keyMove: (key: string) => Place | null;
};
export type BoardDragHandlers = { onPointerDown: Handler; onPointerMove: Handler; onPointerUp: Handler; onPointerCancel: Handler };
export type BoardDrag = { lift: Lift | null; handlers: BoardDragHandlers; onKeyDown: (event: KeyboardEvent<HTMLElement>) => void };

const IDLE_MS = 40;
const MAX_SPEED = 3;
const SAME = 0.5;
const samePlace = (a: Place, b: Place) => a.status === b.status && a.position === b.position;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ours = (animation: Animation) => !(animation instanceof CSSTransition) && !(animation instanceof CSSAnimation);
const gapOf = (column: HTMLElement) => Number.parseFloat(getComputedStyle(column.querySelector(".is-list") ?? column).rowGap) || 0;
const outside = (x: number, lane: Lane) => Math.max(lane.left - x, x - lane.right, 0);

function createDrag(setLift: (lift: Lift | null) => void) {
  let options: BoardDragOptions | null = null;
  let press: Press | null = null;
  let lift: Lift | null = null;
  let lanes: Lane[] = [];
  let target: Place | null = null;
  let pointer: Point | null = null;
  const speed = { v: 0, x: 0, t: 0 };
  let first: Map<string, Point> | null = null;
  let settle: (Point & { tilt: number }) | null = null;
  let refocus: "key" | "pointer" | null = null;

  const show = (next: Lift | null) => {
    lift = next;
    setLift(next);
  };

  const snapshot = () => {
    const root = options?.frame.current;
    if (!root || reducedMotion()) return;
    first = new Map([...root.querySelectorAll<HTMLElement>("[data-flip]")].map((item) => {
      const box = item.getBoundingClientRect();
      return [item.dataset.flip ?? "", { x: box.left, y: box.top }];
    }));
  };

  const measure = (held: Press): Lane[] => {
    const scroller = options?.lanes.current;
    if (!scroller) return [];
    const bounds = scroller.getBoundingClientRect();
    return [...scroller.querySelectorAll<HTMLElement>("[data-column]")].map((column) => {
      const box = column.getBoundingClientRect();
      const pitch = held.height + gapOf(column);
      let after = false;
      const mids: number[] = [];
      for (const item of column.querySelectorAll<HTMLElement>("[data-flip]")) {
        if (item.dataset.flip === "new") {
          after = true;
          continue;
        }
        const each = item.getBoundingClientRect();
        mids.push(each.top + each.height / 2 - bounds.top - (after ? pitch : 0));
      }
      return { status: column.dataset.column ?? "", left: box.left - bounds.left + scroller.scrollLeft, right: box.right - bounds.left + scroller.scrollLeft, mids };
    });
  };

  const retarget = (at: Point): Place | null => {
    const scroller = options?.lanes.current;
    if (!scroller || lanes.length === 0) return target;
    const bounds = scroller.getBoundingClientRect();
    const x = at.x - bounds.left + scroller.scrollLeft;
    const lane = lanes.reduce((best, each) => (outside(x, each) < outside(x, best) ? each : best));
    const next = { status: lane.status, position: lane.mids.filter((mid) => mid < at.y - bounds.top).length };
    if (target && !samePlace(target, next)) snapshot();
    target = next;
    return next;
  };

  const placed = (held: Press, at: Point, place: Place): Lift | null => {
    const root = options?.frame.current;
    if (!root) return null;
    const box = root.getBoundingClientRect();
    return { x: at.x - box.left - held.grabX, y: at.y - box.top - held.grabY, width: held.width, height: held.height, tilt: reducedMotion() ? 0 : tilt(speed.v), target: place };
  };

  const land = (place: Place) => {
    const root = options?.frame.current;
    const from = lift;
    press = null;
    pointer = null;
    lanes = [];
    target = null;
    if (!root || !from) return;
    if (!reducedMotion()) {
      snapshot();
      const box = root.getBoundingClientRect();
      settle = { x: box.left + from.x, y: box.top + from.y, tilt: from.tilt };
    }
    refocus = root.contains(document.activeElement) || document.activeElement === document.body ? "pointer" : null;
    show(null);
    if (options && !samePlace(place, options.home)) options.commit(place);
  };

  const cancel = () => {
    if (options) land(options.home);
  };

  const onPointerDown: Handler = (event) => {
    if (press || !options || event.button !== 0 || !event.isPrimary) return;
    const issue = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-new]") : null;
    if (!issue || !event.currentTarget.contains(issue)) return;
    const box = issue.getBoundingClientRect();
    press = { pointer: event.pointerId, x: event.clientX, y: event.clientY, grabX: event.clientX - box.left, grabY: event.clientY - box.top, width: box.width, height: box.height, lifted: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    issue.focus({ preventScroll: true, focusVisible: false });
  };

  const trackPointer: Handler = (event) => {
    const held = press;
    if (held?.pointer !== event.pointerId || !options) return;
    if (!held.lifted) {
      if (!lifted(event.clientX - held.x, event.clientY - held.y)) return;
      held.lifted = true;
      lanes = measure(held);
      target = options.home;
      Object.assign(speed, { v: 0, x: event.clientX, t: event.timeStamp });
    }
    const elapsed = event.timeStamp - speed.t;
    if (elapsed > 0) speed.v = speed.v * 0.6 + Math.max(-MAX_SPEED, Math.min(MAX_SPEED, (event.clientX - speed.x) / elapsed)) * 0.4;
    Object.assign(speed, { x: event.clientX, t: event.timeStamp });
    pointer = { x: event.clientX, y: event.clientY };
    const place = retarget(pointer) ?? options.home;
    show(placed(held, pointer, place));
  };

  const onPointerUp: Handler = (event) => {
    if (press?.pointer !== event.pointerId) return;
    trackPointer(event);
    if (!press.lifted || !lift) {
      press = null;
      return;
    }
    land(lift.target);
  };

  const onPointerCancel: Handler = (event) => {
    if (press?.pointer !== event.pointerId) return;
    if (lift) cancel();
    else press = null;
  };

  const step = () => {
    const scroller = options?.lanes.current;
    const held = press;
    if (!scroller || !held || !pointer || !lift) return;
    const bounds = scroller.getBoundingClientRect();
    const before = scroller.scrollLeft;
    const by = edgeScroll(pointer.x, bounds.left, bounds.right);
    if (by !== 0) scroller.scrollLeft = before + by;
    const idle = performance.now() - speed.t > IDLE_MS;
    if (idle) speed.v = Math.abs(speed.v) < 0.001 ? 0 : speed.v * 0.6;
    const settled = reducedMotion() ? 0 : tilt(speed.v);
    if (scroller.scrollLeft === before && Math.abs(settled - lift.tilt) < 0.05) return;
    show(placed(held, pointer, retarget(pointer) ?? lift.target));
  };

  return {
    sync(next: BoardDragOptions) {
      options = next;
    },
    afterRender() {
      const root = options?.frame.current;
      if (!root) return;
      if (refocus) {
        const issue = root.querySelector<HTMLElement>("[data-new]");
        issue?.focus({ preventScroll: true, focusVisible: refocus === "key" });
        refocus = null;
        issue?.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      const was = first;
      const from = settle;
      first = null;
      settle = null;
      if (!was && !from) return;
      for (const item of root.querySelectorAll<HTMLElement>("[data-flip]")) {
        const key = item.dataset.flip ?? "";
        const start = key === "new" ? from : was?.get(key);
        if (!start) continue;
        for (const animation of item.getAnimations()) if (ours(animation)) animation.cancel();
        const box = item.getBoundingClientRect();
        const dx = start.x - box.left;
        const dy = start.y - box.top;
        if (key === "new" && from) {
          item.animate([{ transform: `translate(${String(dx)}px, ${String(dy)}px) rotate(${String(from.tilt)}deg) scale(${String(LIFT_SCALE)})` }, { transform: "none" }], { duration: SETTLE_MS, easing: EASE });
        } else if (Math.abs(dx) > SAME || Math.abs(dy) > SAME) {
          item.animate([{ transform: `translate(${String(dx)}px, ${String(dy)}px)` }, { transform: "none" }], { duration: FLIP_MS, easing: EASE });
        }
      }
    },
    run() {
      let frame = 0;
      const tick = () => {
        step();
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      const onKey = (event: globalThis.KeyboardEvent) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        cancel();
      };
      window.addEventListener("keydown", onKey, true);
      return () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("keydown", onKey, true);
      };
    },
    handlers: { onPointerDown, onPointerMove: trackPointer, onPointerUp, onPointerCancel },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (press || !options) return;
      const next = options.keyMove(event.key);
      if (!next) return;
      event.preventDefault();
      if (samePlace(next, options.home)) return;
      refocus = "key";
      options.commit(next);
    },
  };
}

export function useBoardDrag(options: BoardDragOptions): BoardDrag {
  const [lift, setLift] = useState<Lift | null>(null);
  const [drag] = useState(() => createDrag(setLift));
  const dragging = lift !== null;
  useLayoutEffect(() => {
    drag.sync(options);
    drag.afterRender();
  });
  useEffect(() => (dragging ? drag.run() : undefined), [drag, dragging]);
  return { lift, handlers: drag.handlers, onKeyDown: drag.onKeyDown };
}
