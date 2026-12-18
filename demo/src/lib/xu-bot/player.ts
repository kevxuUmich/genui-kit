/* SPDX-License-Identifier: AGPL-3.0
   XU Bot by Kevin Xu, adapted from Bible Strong Avatar Lab by smontlouis
   https://github.com/smontlouis/bible-strong-avatar-lab
   XU plate geometry, rebased eyes and condensed playback. See LICENSE.
*/
import { atIndex, clamp } from "./geometry";
import { interpolate, NEUTRAL, rebase, type Look } from "./engine";

export interface Step {
  look: string;
  holdMs: number;
  transitionMs: number;
  transition: "smooth" | "snappy";
  autoBlink?: false;
  blinkAt?: number;
  blinkMs?: number;
  nod?: { at: number; ms: number; pitch: number; drop: number };
  hop?: { at: number; ms: number; height: number; to: number };
}

export interface Animation {
  playbackMode: "loop" | "once";
  steps: Step[];
  blink: { initialDelayMs: number; minIntervalMs: number; maxIntervalMs: number; durationMs: number };
}

export interface Library {
  looks: Record<string, Look>;
  animations: Record<string, Animation>;
}

export interface Sample {
  look: Look;
  blink: number;
  offset: { x: number; y: number };
  squash: { x: number; y: number };
  step: number;
  moving: boolean;
}

export interface Player {
  play(key: string, now: number, playback?: Animation["playbackMode"]): void;
  rest(look: string): void;
  sample(now: number): Sample;
  pause(now: number): void;
  resume(now: number): void;
  done(): boolean;
}

const ease = (kind: Step["transition"], v: number) => {
  const p = clamp(v, 0, 1);
  return kind === "snappy" ? 1 - (1 - p) ** 3 : p * p * (3 - 2 * p);
};
const smooth = (v: number) => {
  const p = clamp(v, 0, 1);
  return p * p * (3 - 2 * p);
};

const CROUCH = 0.16;
const LAND = 0.84;

const SQUASH = 0.14;
const STRETCH = 0.06;

export function jump(p: number): { lift: number; travel: number; sx: number; sy: number } {
  const bulk = (sy: number) => 1 + (1 - sy) * 0.6;
  if (p < CROUCH) {
    const sy = 1 - SQUASH * Math.sin((clamp(p, 0, 1) / CROUCH) * (Math.PI / 2));
    return { lift: 0, travel: 0, sx: bulk(sy), sy };
  }
  if (p < LAND) {
    const a = (p - CROUCH) / (LAND - CROUCH);

    const sy = 1 - SQUASH + (SQUASH + STRETCH * (1 - a) ** 2) * smooth(a / 0.2);
    return { lift: 4 * a * (1 - a), travel: smooth(a), sx: bulk(sy), sy };
  }
  const sy = 1 - SQUASH * Math.sin((clamp((p - LAND) / (1 - LAND), 0, 1)) * Math.PI);
  return { lift: 0, travel: 1, sx: bulk(sy), sy };
}

function playerState(lib: Library) {
  const looks: Record<string, Look> = { neutral: NEUTRAL };
  for (const [k, v] of Object.entries(lib.looks)) looks[k] = rebase(v);

  const st = {
    anim: null as Animation | null,
    playback: "loop" as Animation["playbackMode"],
    step: 0,
    phase: "hold" as "hold" | "transition",
    phaseStart: 0,
    from: NEUTRAL,
    target: NEUTRAL,
    last: NEUTRAL,
    blinkDue: Infinity,
    blinkStart: -Infinity,
    blinkDur: 260,
    paused: false,
    pausedAt: 0,
    done: false,

    stand: 0,
  };

  const lookOf = (key: string) => {
    const l = looks[key];
    if (!l) throw new Error(`xu-bot: no look called "${key}"`);
    return l;
  };

  return { st, lookOf };
}

type State = ReturnType<typeof playerState>;

function advance({ st, lookOf }: State, random: () => number, now: number) {
  const a = st.anim;
  if (!a || st.paused) return;
  if (now >= st.blinkDue) {
    const interval = a.blink.minIntervalMs + clamp(random(), 0, 1) * (a.blink.maxIntervalMs - a.blink.minIntervalMs);
    if (atIndex(a.steps, st.step).autoBlink === false) {
      st.blinkDue = now + a.blink.minIntervalMs;
    } else {
      const start = st.blinkDue;
      st.blinkStart = start;
      st.blinkDur = a.blink.durationMs;
      st.blinkDue = start + a.blink.durationMs + interval;
      if (st.blinkDue < now) st.blinkDue = now + interval;
    }
  }
  let safety = a.steps.length * 4 + 4;
  while (safety-- > 0) {
    const s = atIndex(a.steps, st.step);
    const dur = st.phase === "transition" ? s.transitionMs : s.holdMs;
    if (now < st.phaseStart + dur) break;
    st.phaseStart += dur;
    if (st.phase === "transition") {
      st.phase = "hold";
      st.from = st.target;
      if (s.blinkAt !== undefined) {
        st.blinkStart = st.phaseStart + s.blinkAt;
        st.blinkDur = s.blinkMs ?? a.blink.durationMs;
        st.blinkDue = Math.max(st.blinkDue, st.blinkStart + st.blinkDur + a.blink.minIntervalMs);
      }
      continue;
    }

    const hop = atIndex(a.steps, st.step).hop;
    if (hop) st.stand = hop.to;
    let next = st.step + 1;
    if (next >= a.steps.length) {
      if (st.playback === "once") {
        st.phaseStart = Infinity;
        st.done = true;
        break;
      }
      next = 0;
    }
    st.step = next;
    st.phase = "transition";
    st.from = st.target;
    st.target = lookOf(atIndex(a.steps, next).look);
  }
}

function sample(state: State, random: () => number, now: number): Sample {
  const { st } = state;
  const t = st.paused ? st.pausedAt : now;
  advance(state, random, t);
  const a = st.anim;
  let look = st.target;
  let moving = false;
  if (a && st.phase === "transition") {
    const s = atIndex(a.steps, st.step);
    look = interpolate(st.from, st.target, ease(s.transition, (t - st.phaseStart) / Math.max(1, s.transitionMs)));
    moving = true;
  }
  const offset = { x: st.stand, y: 0 };
  const squash = { x: 1, y: 1 };
  if (a && st.phase === "hold") {
    const { nod, hop } = atIndex(a.steps, st.step);
    if (nod) {
      const p = (t - st.phaseStart - nod.at) / nod.ms;
      if (p > 0 && p < 1) {
        const dip = 0.5 - 0.5 * Math.cos(2 * Math.PI * p);
        look = { ...look, headX: look.headX - nod.pitch * dip };
        offset.y += nod.drop * dip;
        moving = true;
      }
    }
    if (hop) {
      const p = (t - st.phaseStart - hop.at) / hop.ms;
      if (p >= 1) offset.x = hop.to;
      else if (p >= 0) {
        const j = jump(p);
        offset.x = st.stand + (hop.to - st.stand) * j.travel;
        offset.y -= hop.height * j.lift;
        squash.x = j.sx;
        squash.y = j.sy;
        moving = true;
      }
    }
  }
  let blink = 1;
  if (a) {
    const p = (t - st.blinkStart) / st.blinkDur;
    if (p >= 0 && p < 1) {
      blink = Math.abs(p * 2 - 1);
      moving = true;
    }
  }
  st.last = look;
  return { look, blink, offset, squash, step: st.step, moving };
}

export function createPlayer(lib: Library, random: () => number = Math.random): Player {
  const state = playerState(lib);
  const { st, lookOf } = state;
  return {
    play(key, now, playback) {
      const a = lib.animations[key];
      if (!a) throw new Error(`xu-bot: no animation called "${key}"`);
      st.anim = a;
      st.playback = playback ?? a.playbackMode;
      st.step = 0;
      st.phase = "transition";
      st.phaseStart = now;
      st.from = st.last;
      st.target = lookOf(atIndex(a.steps, 0).look);
      st.blinkDue = now + a.blink.initialDelayMs;
      st.blinkStart = -Infinity;
      st.blinkDur = a.blink.durationMs;
      st.paused = false;
      st.done = false;
      st.stand = 0;
    },
    rest(key) {
      st.anim = null;
      st.done = false;
      st.from = st.target = st.last = lookOf(key);
    },
    sample: (now) => sample(state, random, now),
    pause(now) {
      if (st.paused) return;
      st.paused = true;
      st.pausedAt = now;
    },
    resume(now) {
      if (!st.paused) return;
      const d = now - st.pausedAt;
      st.phaseStart += d;
      st.blinkDue += d;
      st.blinkStart += d;
      st.paused = false;
    },
    done: () => st.done,
  };
}

export interface Lifecycle {
  tick(now: number): void;
  stage(): string;
}

export function runLifecycle(player: Player, stages: readonly string[], start = 0): Lifecycle {
  let i = start;
  let started = false;
  const begin = (now: number) => {
    player.play(atIndex(stages, i), now, "once");
    started = true;
  };
  return {
    tick(now) {
      if (!started) begin(now);
      else if (player.done()) {
        i = (i + 1) % stages.length;
        begin(now);
      }
    },
    stage: () => atIndex(stages, i),
  };
}
