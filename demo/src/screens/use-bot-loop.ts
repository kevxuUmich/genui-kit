import { useLayoutEffect, type RefObject } from "react";
import { NEUTRAL, render, type Frame } from "../lib/xu-bot/engine";
import { buildHead } from "../lib/xu-bot/geometry";
import { DOOR_LIFECYCLE, library, LIFECYCLE_START } from "../lib/xu-bot/looks";
import { createPlayer, runLifecycle } from "../lib/xu-bot/player";

const HEAD = buildHead();
const FOOT = 116;
export const REST = render(HEAD, NEUTRAL);

function painter(svg: SVGSVGElement) {
  const part = (name: string) => {
    const element = svg.querySelector(`[data-p="${name}"]`);
    if (!element) throw new Error(`Missing XU Bot part ${name}`);
    return element;
  };
  const fill = part("fill");
  const cut = part("cut");
  const left = part("eyeL");
  const right = part("eyeR");
  const mark = part("mark");
  const rig = part("rig");
  return (frame: Frame, x = 0, y = 0, sx = 1, sy = 1) => {
    fill.setAttribute("d", frame.silhouette);
    cut.setAttribute("d", frame.silhouette);
    left.setAttribute("d", frame.leftEye);
    right.setAttribute("d", frame.rightEye);
    mark.setAttribute("d", frame.mark);
    if (x || y || sx !== 1 || sy !== 1) {
      rig.setAttribute("transform", `translate(${x.toFixed(2)} ${(y + FOOT).toFixed(2)}) scale(${sx.toFixed(2)} ${sy.toFixed(2)}) translate(0 ${String(-FOOT)})`);
    } else rig.removeAttribute("transform");
  };
}

export function useBotLoop(ref: RefObject<SVGSVGElement | null>): void {
  useLayoutEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const draw = painter(svg);
    const player = createPlayer(library);
    player.rest("eyes-closed");
    const life = runLifecycle(player, DOOR_LIFECYCLE, LIFECYCLE_START);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let request = 0;
    let still = "";
    const tick = (now: number) => {
      request = requestAnimationFrame(tick);
      life.tick(now);
      const sample = player.sample(now);
      const step = life.stage() + String(sample.step);
      if (!sample.moving && step === still) return;
      draw(render(HEAD, sample.look, sample.blink), sample.offset.x, sample.offset.y, sample.squash.x, sample.squash.y);
      still = sample.moving ? "" : step;
    };
    const sync = () => {
      if (visible && !reduce.matches) {
        if (request) return;
        player.resume(performance.now());
        still = "";
        request = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(request);
        request = 0;
        player.pause(performance.now());
        if (reduce.matches) draw(REST);
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      sync();
    });
    observer.observe(svg);
    reduce.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      reduce.removeEventListener("change", sync);
      cancelAnimationFrame(request);
    };
  }, [ref]);
}
