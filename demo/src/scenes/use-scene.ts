import type { Composer } from "@kevinxu-cmd/genui-kit/react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { localTransport } from "../local-route";
import type { DemoTransport } from "../transport";
import pace from "./pace.json";
import { advance, START, still, timeline, type Act } from "./player";
import { sceneAt, type Pace, type SceneId, type SceneStep } from "./script";

type Scenes = { paused: boolean; stopped: Record<SceneId, boolean>; active: Record<SceneId, string | null> };
type Options = {
  id: SceneId;
  steps: SceneStep[];
  composer: Composer;
  frame: RefObject<HTMLElement | null>;
  opening: string;
  onEnd: () => void;
};

const KEY = "genui-kit.scenes";
const STILL = "(prefers-reduced-motion: reduce)";
const ENTER = { key: "Enter", metaKey: false, ctrlKey: false, shiftKey: false, preventDefault: () => undefined };

export const sceneTransport: DemoTransport = { ...localTransport, pathOf: () => "local", subscribe: () => () => undefined };

function remembered(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "paused";
  } catch {
    return false;
  }
}

let scenes: Scenes = { paused: remembered(), stopped: { chat: false, home: false }, active: { chat: null, home: null } };
const listeners = new Set<() => void>();

function publish(next: Scenes): void {
  scenes = next;
  for (const listener of listeners) listener();
}

function highlight(id: SceneId, action: string | null): void {
  if (scenes.active[id] !== action) publish({ ...scenes, active: { ...scenes.active, [id]: action } });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function remember(paused: boolean): boolean {
  try {
    if (paused) sessionStorage.setItem(KEY, "paused");
    else sessionStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

export function pauseScenes(paused: boolean): void {
  remember(paused);
  publish({ ...scenes, paused });
}

export const useScenes = (): Scenes => useSyncExternalStore(subscribe, () => scenes, () => scenes);

const onMotion = (listener: () => void) => {
  const query = window.matchMedia(STILL);
  query.addEventListener("change", listener);
  return () => {
    query.removeEventListener("change", listener);
  };
};
const prefersStill = () => window.matchMedia(STILL).matches;

export const useStill = (): boolean => useSyncExternalStore(onMotion, prefersStill, () => false);

const onTab = (listener: () => void) => {
  document.addEventListener("visibilitychange", listener);
  return () => {
    document.removeEventListener("visibilitychange", listener);
  };
};
const tabShown = () => document.visibilityState !== "hidden";

function useSeen(frame: RefObject<HTMLElement | null>, selector: string | null): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const root = frame.current;
    const target = selector === null ? root : root?.querySelector(selector);
    if (!target) return;
    const whole = selector !== null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setSeen(whole ? entry.intersectionRatio >= 0.99 : entry.isIntersecting);
      },
      { threshold: whole ? [0, 0.99, 1] : [0] },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [frame, selector]);
  return seen;
}

function approveButton(o: Options, item: string): HTMLButtonElement | null {
  return o.frame.current?.querySelector<HTMLButtonElement>(`[data-item="${item}"]:not([data-state]) .btn[data-kind="primary"]:not(:disabled)`) ?? null;
}

function candidate(o: Options, field: string, label: string) {
  return o.composer.card?.picks.find((choice) => choice.field === field)?.candidates.find((option) => option.label === label);
}

function ready(act: Act, o: Options): boolean {
  const card = o.composer.card;
  if (act.type === "key") return card?.stage === "shown";
  if (act.type === "edit") return card !== null && (card.stage === "open" || card.runsAlone) && !card.filling;
  if (act.type === "pick") return card?.stage === "open" && candidate(o, act.field, act.label) !== undefined;
  if (act.type === "confirm") return card?.stage === "open" && card.canConfirm && !card.filling;
  if (act.type === "approve") return approveButton(o, act.item) !== null;
  return true;
}

function perform(act: Act, o: Options, typed: RefObject<string>): void {
  if (act.type === "char" || act.type === "type") {
    typed.current += act.text;
    o.composer.setText(typed.current);
  }
  if (act.type === "select") {
    highlight(o.id, act.example.action);
    o.composer.force(act.example.action);
  }
  if (act.type === "key") {
    highlight(o.id, o.composer.card?.action ?? null);
    o.composer.onKeyDown(ENTER);
  }
  if (act.type === "edit") o.composer.card?.props.set(act.fields);
  if (act.type === "pick") {
    const choice = candidate(o, act.field, act.label);
    if (choice) o.composer.pick(act.field, choice);
  }
  if (act.type === "confirm") o.composer.confirm();
  if (act.type === "approve") approveButton(o, act.item)?.click();
}

export type Loop = { round: number; steps: SceneStep[]; ending: boolean; end: () => void };

export const FADE_OUT_MS = 200;

export function useLoop(id: SceneId): Loop {
  const [round, setRound] = useState(0);
  const [ending, setEnding] = useState(false);
  useEffect(() => {
    if (!ending) return;
    const timer = setTimeout(() => {
      setEnding(false);
      if (scenes.stopped[id]) return;
      highlight(id, null);
      setRound((n) => n + 1);
    }, FADE_OUT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [ending, id]);
  return { round, steps: sceneAt(id, round), ending, end: () => { setEnding(true); } };
}

export function useScene(o: Options): { stopped: boolean; stop: () => void } {
  const { paused, stopped } = useScenes();
  const halted = stopped[o.id];
  const [calm] = useState(prefersStill);
  const [beats] = useState(() => (calm ? still(o.steps) : timeline(o.steps, pace as Pace)));
  const [started, setStarted] = useState(false);
  const whole = useSeen(o.frame, o.opening);
  const near = useSeen(o.frame, null);
  const shown = useSyncExternalStore(onTab, tabShown, () => true);
  const live = !halted && (calm || (!paused && shown && (started ? near : whole)));
  const latest = useRef(o);
  const clock = useRef(START);
  const typed = useRef("");
  useLayoutEffect(() => {
    latest.current = o;
  });
  useEffect(() => {
    if (!live) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const step = advance(beats, clock.current, now - last, (act) => ready(act, latest.current));
      last = now;
      clock.current = step.clock;
      if (step.fire) {
        perform(step.fire, latest.current, typed);
        setStarted(true);
      }
      if (!step.done) frame = requestAnimationFrame(tick);
      else if (!calm) latest.current.onEnd();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [live, beats, calm]);
  return {
    stopped: halted,
    stop: () => {
      if (!scenes.stopped[o.id]) publish({ ...scenes, stopped: { ...scenes.stopped, [o.id]: true } });
    },
  };
}
