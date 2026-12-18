/* SPDX-License-Identifier: AGPL-3.0
   XU Bot by Kevin Xu, adapted from Bible Strong Avatar Lab by smontlouis
   https://github.com/smontlouis/bible-strong-avatar-lab
   XU plate geometry, rebased eyes and condensed playback. See LICENSE.
*/
import { atIndex, nearestAngle, rad, qAxis, qEuler, qRotate, project, SHAPE, eyeZ, roundedRect, type Vec3, type Pt, type PartKey, type Head } from "./geometry";

export interface Look {
  headX: number;
  headY: number;
  headZ: number;
  widthLeft: number;
  widthRight: number;
  heightLeft: number;
  heightRight: number;
  spacing: number;
  positionXLeft: number;
  positionXRight: number;
  positionYLeft: number;
  positionYRight: number;
  leftAngle: number;
  rightAngle: number;
  lid?: number;
  lidTilt?: number;
}
type EyeField = Exclude<keyof Look, "headX" | "headY" | "headZ" | "lid" | "lidTilt">;

const LAB_EYES: Record<EyeField, number> = {
  widthLeft: 20, widthRight: 20, heightLeft: 50, heightRight: 50, spacing: 35,
  positionXLeft: 0, positionXRight: 0, positionYLeft: -7, positionYRight: -7, leftAngle: 0, rightAngle: 0,
};

const XU_EYES: Record<EyeField, number> = {
  widthLeft: 30, widthRight: 30, heightLeft: 47, heightRight: 47, spacing: 60,
  positionXLeft: 0, positionXRight: 0, positionYLeft: 16, positionYRight: 16, leftAngle: 0, rightAngle: 0,
};

const EYE_DELTA_SCALE = 0.86;

const EYE_DROP_SCALE = 0.6;

export const NEUTRAL: Look = { headX: 0, headY: 0, headZ: 0, ...XU_EYES, lid: 0, lidTilt: 0 };

export function rebase(lab: Look): Look {
  const r: Look = { ...lab, lid: lab.lid ?? 0, lidTilt: lab.lidTilt ?? 0 };
  for (const f of Object.keys(LAB_EYES) as EyeField[]) {
    const scale = f.endsWith("Angle") ? 1 : f.startsWith("positionY") ? EYE_DROP_SCALE : EYE_DELTA_SCALE;
    r[f] = XU_EYES[f] + (lab[f] - LAB_EYES[f]) * scale;
  }
  r.widthLeft = Math.max(9, r.widthLeft);
  r.widthRight = Math.max(9, r.widthRight);
  r.heightLeft = Math.max(9, r.heightLeft);
  r.heightRight = Math.max(9, r.heightRight);
  return r;
}

const FIELDS = [
  "headX", "headY", "headZ", "widthLeft", "widthRight", "heightLeft", "heightRight", "spacing",
  "positionXLeft", "positionXRight", "positionYLeft", "positionYRight", "leftAngle", "rightAngle", "lid", "lidTilt",
] as const;
const ANGLE_FIELDS = new Set<string>(["headX", "headY", "headZ", "leftAngle", "rightAngle"]);

export function interpolate(a: Look, b: Look, p: number): Look {
  const r: Look = { ...b };
  for (const f of FIELDS) {
    const from = a[f] ?? 0;
    let to = b[f] ?? 0;
    if (ANGLE_FIELDS.has(f)) to = nearestAngle(to, from);
    r[f] = from + (to - from) * p;
  }
  return r;
}

export interface Frame {
  mark: string;
  silhouette: string;
  leftEye: string;
  rightEye: string;
  strokeWidth: number;
}

const f1 = (n: number) => (Math.round(n * 10) / 10).toString();
const polyline = (pts: (Vec3 | Pt)[]) => {
  let s = `M${f1(atIndex(pts, 0)[0])} ${f1(atIndex(pts, 0)[1])}`;
  for (let i = 1; i < pts.length; i++) s += `L${f1(atIndex(pts, i)[0])} ${f1(atIndex(pts, i)[1])}`;
  return s;
};
const join = (...lists: Vec3[][]) => {
  const out: Vec3[] = [];
  for (const l of lists) {
    l.forEach((p, i) => {
      if (out.length && i === 0) {
        const last = atIndex(out, out.length - 1);
        if (Math.hypot(last[0] - p[0], last[1] - p[1]) < 0.01) return;
      }
      out.push(p);
    });
  }
  return out;
};

export function render(head: Head, e: Look, blink = 1): Frame {
  const o = SHAPE;
  const qBody = qEuler(rad(e.headX * o.bodyTurn), rad(e.headY * o.bodyTurn), rad(e.headZ));
  const qEye = qEuler(rad(e.headX * o.eyePitch), rad(e.headY * o.eyeTurn), 0);
  const qRoll = qAxis([0, 0, 1], rad(e.headZ));
  const pr = {} as Record<PartKey, Vec3[]>;
  for (const k of Object.keys(head.parts) as PartKey[]) {
    pr[k] = head.parts[k].map((p) => project(qRotate(qBody, p)));
  }
  const eye = (side: -1 | 1) => {
    const S = side < 0 ? "Left" : "Right";
    const w = e[`width${S}` as const];
    const h = 5 + (e[`height${S}` as const] - 5) * blink;
    const cx = (side * e.spacing) / 2 + e[`positionX${S}` as const];
    const cy = e[`positionY${S}` as const];
    const a = rad(side < 0 ? e.leftAngle : e.rightAngle);
    const lid = e.lid ?? 0;
    const slope = Math.tan(rad(e.lidTilt ?? 0));
    const pts = roundedRect(w, h).map(([lx, ly0]): Vec3 => {
      let ly = ly0;
      if (lid > 0.001) {
        const yl = Math.min(h / 2 - 1, -h / 2 + lid * h - side * slope * lx);
        if (ly < yl) ly = yl;
      }
      const x = cx + lx * Math.cos(a) - ly * Math.sin(a);
      const y = cy + lx * Math.sin(a) + ly * Math.cos(a);
      const r = qRotate(qEye, [x, y - o.eyeCenterY, eyeZ(x, y)]);
      return project(qRotate(qRoll, [r[0], r[1] + o.eyeCenterY, r[2]]));
    });
    return polyline(pts) + "Z";
  };
  return {
    mark: polyline(join(pr.arm1, pr.uR, pr.uL, pr.arm2)),
    silhouette: polyline(join(pr.uR, pr.uL, pr.armUpper2, pr.armUpper1)) + "Z",
    leftEye: eye(-1),
    rightEye: eye(1),
    strokeWidth: head.strokeWidth,
  };
}
