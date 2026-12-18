/* SPDX-License-Identifier: AGPL-3.0
   XU Bot by Kevin Xu, adapted from Bible Strong Avatar Lab by smontlouis
   https://github.com/smontlouis/bible-strong-avatar-lab
   XU plate geometry, rebased eyes and condensed playback. See LICENSE.
*/
export function atIndex<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new RangeError("Missing XU Bot point or animation step");
  return item;
}

export type Pt = [number, number];
export type Vec3 = [number, number, number];
type Quat = [number, number, number, number];

const FOCAL = 620;
export const rad = (d: number) => (d * Math.PI) / 180;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const qNorm = ([w, x, y, z]: Quat): Quat => {
  const l = Math.hypot(w, x, y, z) || 1;
  return [w / l, x / l, y / l, z / l];
};
const qMul = ([aw, ax, ay, az]: Quat, [bw, bx, by, bz]: Quat): Quat =>
  qNorm([
    aw * bw - ax * bx - ay * by - az * bz,
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
  ]);
export const qAxis = ([x, y, z]: Vec3, a: number): Quat => {
  const s = Math.sin(a / 2);
  return qNorm([Math.cos(a / 2), x * s, y * s, z * s]);
};
export const qEuler = (x: number, y: number, z: number) =>
  qMul(qMul(qAxis([0, 0, 1], z), qAxis([1, 0, 0], x)), qAxis([0, 1, 0], y));
export const qRotate = ([w, x, y, z]: Quat, [px, py, pz]: Vec3): Vec3 => {
  const tx = 2 * (y * pz - z * py);
  const ty = 2 * (z * px - x * pz);
  const tz = 2 * (x * py - y * px);
  return [px + w * tx + (y * tz - z * ty), py + w * ty + (z * tx - x * tz), pz + w * tz + (x * ty - y * tx)];
};
export const project = ([x, y, z]: Vec3): Vec3 => {
  const d = FOCAL - z;
  const s = Math.abs(d) < 1e-4 ? FOCAL / 1e-4 : FOCAL / d;
  return [x * s, y * s, z];
};
export const nearestAngle = (angle: number, current: number) => {
  let r = angle;
  while (r - current > 180) r -= 360;
  while (r - current < -180) r += 360;
  return r;
};

const LOGO = {
  tipL: [7.04405, 8.00011] as Pt,
  tipR: [67.5864, 8] as Pt,
  uRight: [[67.5864, 8], [67.5864, 8], [78.9771, 63.5625], [37.0911, 63.5625]] as Pt[],
  uLeft: [[37.0911, 63.5625], [-4.79478, 63.5625], [7.04405, 8.00011], [7.04405, 8.00011]] as Pt[],
  top: 8,
  bottom: 63.5625,
  strokeWidth: 10.3188,
};

const K = 3.6;
const CX = (LOGO.tipL[0] + LOGO.tipR[0]) / 2;
const CY = (LOGO.top + LOGO.bottom) / 2;
const toFace = ([x, y]: Pt): Pt => [(x - CX) * K, (y - CY) * K];

const bez = (p: Pt[], t: number): Pt => {
  const u = 1 - t;
  const at = (i: 0 | 1) =>
    u * u * u * atIndex(p, 0)[i] + 3 * u * u * t * atIndex(p, 1)[i] + 3 * u * t * t * atIndex(p, 2)[i] + t * t * t * atIndex(p, 3)[i];
  return [at(0), at(1)];
};
const tAtY = (curve: Pt[], y: number, increasing: boolean) => {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const yy = bez(curve, mid)[1];
    if (increasing ? yy < y : yy > y) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};

export const SHAPE = {
  armDrop: 0.5,

  armBow: 0.056,

  weight: 0.86,

  bodyTurn: 0.4,

  bodyDepth: 30,

  eyeTurn: 0.9,

  eyePitch: 0.7,

  eyeCenterY: 22,
  eyeRx: 100,
  eyeRy: 150,
  eyeRz: 72,
};

export type PartKey = "arm1" | "uR" | "uL" | "arm2" | "armUpper1" | "armUpper2";

export interface Head {
  parts: Record<PartKey, Vec3[]>;
  strokeWidth: number;
}

function crossing(arm1: Pt[], arm2: Pt[]) {
  let cross: { i: number; j: number; point: Pt } | null = null;
  for (let i = 0; i < arm1.length - 1 && !cross; i++) {
    for (let j = 0; j < arm2.length - 1; j++) {
      const p = atIndex(arm1, i);
      const r: Pt = [atIndex(arm1, i + 1)[0] - p[0], atIndex(arm1, i + 1)[1] - p[1]];
      const q = atIndex(arm2, j);
      const s: Pt = [atIndex(arm2, j + 1)[0] - q[0], atIndex(arm2, j + 1)[1] - q[1]];
      const den = r[0] * s[1] - r[1] * s[0];
      if (Math.abs(den) < 1e-9) continue;
      const t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / den;
      const u = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        cross = { i, j, point: [p[0] + r[0] * t, p[1] + r[1] * t] };
        break;
      }
    }
  }
  if (!cross) throw new Error("xu-bot: the X's arms do not cross");
  return cross;
}

export function buildHead(): Head {
  const o = SHAPE;
  const yEnd = LOGO.top + (LOGO.bottom - LOGO.top) * o.armDrop;
  const uR: Pt[] = [];
  const uL: Pt[] = [];
  const N = 72;
  for (let i = 0; i <= N; i++) uR.push(bez(LOGO.uRight, i / N));
  for (let i = 0; i <= N; i++) uL.push(bez(LOGO.uLeft, i / N));
  const endR = bez(LOGO.uRight, tAtY(LOGO.uRight, yEnd, true));
  const endL = bez(LOGO.uLeft, tAtY(LOGO.uLeft, yEnd, false));

  const arm = (from: Pt, to: Pt): Pt[] => {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const len = Math.hypot(dx, dy);
    let nx = dy / len;
    let ny = -dx / len;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const b = o.armBow * len;
    const c1: Pt = [from[0] + dx / 3 + nx * b, from[1] + dy / 3 + ny * b];
    const c2: Pt = [from[0] + (2 * dx) / 3 + nx * b, from[1] + (2 * dy) / 3 + ny * b];
    const pts: Pt[] = [];
    const M = 48;
    for (let i = 0; i <= M; i++) pts.push(bez([from, c1, c2, to], i / M));
    return pts;
  };
  const arm1 = arm(endL, LOGO.tipR);
  const arm2 = arm(LOGO.tipL, endR);
  const cross = crossing(arm1, arm2);
  const face: Record<PartKey, Pt[]> = {
    arm1: arm1.map(toFace),
    uR: uR.map(toFace),
    uL: uL.map(toFace),
    arm2: arm2.map(toFace),
    armUpper2: [...arm2.slice(0, cross.j + 1), cross.point].map(toFace),
    armUpper1: [cross.point, ...arm1.slice(cross.i + 1)].map(toFace),
  };

  const bodyZ = (x: number, y: number) => o.bodyDepth * (1 - (x / 150) ** 2 - (y / 150) ** 2);

  const rest = ([x, y, z]: Vec3): Vec3 => [(x * (FOCAL - z)) / FOCAL, (y * (FOCAL - z)) / FOCAL, z];
  const parts = {} as Record<PartKey, Vec3[]>;
  for (const k of Object.keys(face) as PartKey[]) {
    parts[k] = face[k].map(([x, y]) => rest([x, y, bodyZ(x, y)]));
  }
  return { parts, strokeWidth: LOGO.strokeWidth * K * o.weight };
}

export const eyeZ = (x: number, y: number) =>
  SHAPE.eyeRz *
  Math.sqrt(Math.max(0, 1 - (x / SHAPE.eyeRx) ** 2)) *
  Math.sqrt(Math.max(0, 1 - ((y - SHAPE.eyeCenterY) / SHAPE.eyeRy) ** 2));

const ARC_SAMPLES = 14;
export const roundedRect = (w: number, h: number): Pt[] => {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(hw, hh);
  const pts: Pt[] = [];
  const line = (a: Pt, b: Pt) => {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5));
    for (let i = 0; i < n; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  };
  const arc = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i < ARC_SAMPLES; i++) {
      const a = a0 + (i / ARC_SAMPLES) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  line([-hw + r, -hh], [hw - r, -hh]);
  arc(hw - r, -hh + r, -Math.PI / 2);
  line([hw, -hh + r], [hw, hh - r]);
  arc(hw - r, hh - r, 0);
  line([hw - r, hh], [-hw + r, hh]);
  arc(-hw + r, hh - r, Math.PI / 2);
  line([-hw, hh - r], [-hw, -hh + r]);
  arc(-hw + r, -hh + r, Math.PI);
  return pts;
};
