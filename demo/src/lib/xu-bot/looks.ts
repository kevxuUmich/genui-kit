/* SPDX-License-Identifier: AGPL-3.0
   XU Bot by Kevin Xu, adapted from Bible Strong Avatar Lab by smontlouis
   https://github.com/smontlouis/bible-strong-avatar-lab
   XU plate geometry, rebased eyes and condensed playback. See LICENSE.
*/
import type { Animation, Library } from "./player";
import type { Look } from "./engine";

const looks: Record<string, Look> = {
  "eyes-closed": { headX: -8.75, headY: -8.74, headZ: -10.77, widthLeft: 56.13, widthRight: 56.13, heightLeft: 15.5, heightRight: 15.16, spacing: 69.28, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "drowsy-closed": { headX: 10.29, headY: 3.4, headZ: 7.58, widthLeft: 55.67, widthRight: 55.67, heightLeft: 14.62, heightRight: 14.62, spacing: 68.42, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "sleepy-squint": { headX: 3.4, headY: 13.23, headZ: 8.98, widthLeft: 51.77, widthRight: 51.77, heightLeft: 13.03, heightRight: 13.03, spacing: 63.87, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "cracked-open": { headX: -4, headY: -5, headZ: -6, widthLeft: 36, widthRight: 36, heightLeft: 25, heightRight: 25, spacing: 52, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "awake": { headX: 2, headY: 3, headZ: 2, widthLeft: 21, widthRight: 21, heightLeft: 52, heightRight: 52, spacing: 35, positionXLeft: 0, positionXRight: 0, positionYLeft: -7, positionYRight: -7, leftAngle: 0, rightAngle: 0 },
  "upward-side-glance": { headX: 7.3, headY: 27.8, headZ: -16.1, widthLeft: 22.5, widthRight: 22.5, heightLeft: 42.38, heightRight: 42.38, spacing: 54.3, positionXLeft: 0, positionXRight: 0, positionYLeft: -20.5, positionYRight: -20.5, leftAngle: 0, rightAngle: 0 },
  "upward-left-glance": { headX: 7.3, headY: -27.8, headZ: 16.1, widthLeft: 22.5, widthRight: 22.5, heightLeft: 42.38, heightRight: 42.38, spacing: 54.3, positionXLeft: 0, positionXRight: 0, positionYLeft: -20.5, positionYRight: -20.5, leftAngle: 0, rightAngle: 0 },
  "attentive-left": { headX: 1.43, headY: 6.19, headZ: 10.56, widthLeft: 23.84, widthRight: 23.84, heightLeft: 58.13, heightRight: 58.13, spacing: 56.8, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "downward-gaze": { headX: -15.06, headY: 0.14, headZ: -14.55, widthLeft: 22.4, widthRight: 22.4, heightLeft: 54.57, heightRight: 54.57, spacing: 57.7, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "gentle-downward-gaze": { headX: -6.08, headY: -11.04, headZ: -13.97, widthLeft: 23.05, widthRight: 23.05, heightLeft: 58.69, heightRight: 58.69, spacing: 56.2, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "curious-left": { headX: -12.3, headY: -17.6, headZ: 5.91, widthLeft: 20.61, widthRight: 20.61, heightLeft: 47.77, heightRight: 47.77, spacing: 54.9, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 23.52, rightAngle: -24.04 },
  "angry-left": { headX: -14.75, headY: -19.35, headZ: 5.63, widthLeft: 19.6, widthRight: 19.6, heightLeft: 48.64, heightRight: 48.64, spacing: 55.1, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: -27.61, rightAngle: 26.15 },
  "skeptical-left": { headX: 3.53, headY: -7.08, headZ: 9.83, widthLeft: 24.31, widthRight: 48.92, heightLeft: 59.28, heightRight: 13.41, spacing: 62.22, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "playful-right": { headX: -4.4, headY: 14.07, headZ: -16.13, widthLeft: 19.05, widthRight: 19.05, heightLeft: 43.37, heightRight: 43.37, spacing: 51.73, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 26.29, rightAngle: -20.25 },
  "skeptical-right": { headX: -16.53, headY: -3.77, headZ: -13.73, widthLeft: 23.09, widthRight: 49.92, heightLeft: 57.68, heightRight: 12.43, spacing: 56.3, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "far-right-glance": { headX: 0.32, headY: 35.31, headZ: -10.9, widthLeft: 22.46, widthRight: 22.46, heightLeft: 39.82, heightRight: 39.82, spacing: 53.9, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "asymmetric-down-right": { headX: -20.06, headY: 12.61, headZ: -12.7, widthLeft: 42.5, widthRight: 22.1, heightLeft: 41.8, heightRight: 22.2, spacing: 61.7, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "surprised-left": { headX: 2.95, headY: -16.05, headZ: -20.92, widthLeft: 51.68, widthRight: 51.68, heightLeft: 51.74, heightRight: 51.74, spacing: 70.9, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "wide-down-left": { headX: -17.13, headY: 18.07, headZ: 13.89, widthLeft: 35.45, widthRight: 35.45, heightLeft: 79.1, heightRight: 79.1, spacing: 70.8, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "wide-downward-gaze": { headX: -19.21, headY: 15.2, headZ: 11.8, widthLeft: 52.08, widthRight: 53.11, heightLeft: 51.47, heightRight: 52.19, spacing: 69.5, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "asymmetric-up-left": { headX: 6.59, headY: 4.74, headZ: 12.84, widthLeft: 42.1, widthRight: 22.2, heightLeft: 41.7, heightRight: 22.1, spacing: 60.4, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "scan-left": { headX: -16, headY: -15, headZ: 3, widthLeft: 22, widthRight: 22, heightLeft: 47, heightRight: 47, spacing: 36, positionXLeft: 0, positionXRight: 0, positionYLeft: 4, positionYRight: 4, leftAngle: 0, rightAngle: 0 },
  "scan-middle": { headX: -17.5, headY: -3, headZ: 1, widthLeft: 22, widthRight: 22, heightLeft: 47, heightRight: 47, spacing: 36, positionXLeft: 0, positionXRight: 0, positionYLeft: 4, positionYRight: 4, leftAngle: 0, rightAngle: 0 },
  "scan-right": { headX: -16, headY: 11, headZ: -2, widthLeft: 22, widthRight: 22, heightLeft: 47, heightRight: 47, spacing: 36, positionXLeft: 0, positionXRight: 0, positionYLeft: 4, positionYRight: 4, leftAngle: 0, rightAngle: 0 },
  "focus-down": { headX: -20, headY: 2, headZ: 0, widthLeft: 23, widthRight: 23, heightLeft: 43, heightRight: 43, spacing: 36, positionXLeft: 0, positionXRight: 0, positionYLeft: 6, positionYRight: 6, leftAngle: 0, rightAngle: 0 },

  "joyful-up": { headX: 6, headY: 0, headZ: 0, widthLeft: 32, widthRight: 32, heightLeft: 80, heightRight: 80, spacing: 58, positionXLeft: 0, positionXRight: 0, positionYLeft: -10, positionYRight: -10, leftAngle: 0, rightAngle: 0 },
  "joyful-wide": { headX: -2.09, headY: -15.9, headZ: -14.47, widthLeft: 34.2, widthRight: 34.2, heightLeft: 85.33, heightRight: 83.18, spacing: 59.41, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "joyful-wide-right": { headX: -2.09, headY: 15.9, headZ: 14.47, widthLeft: 34.2, widthRight: 34.2, heightLeft: 83.18, heightRight: 85.33, spacing: 59.41, positionXLeft: 0, positionXRight: 0, positionYLeft: 0, positionYRight: 0, leftAngle: 0, rightAngle: 0 },
  "scowl": { headX: -18, headY: 5, headZ: -1, widthLeft: 23, widthRight: 23, heightLeft: 46, heightRight: 46, spacing: 36, positionXLeft: 0, positionXRight: 0, positionYLeft: 5, positionYRight: 5, leftAngle: 0, rightAngle: 0, lid: 0.3, lidTilt: 27 },
};

const step = (look: string, holdMs = 2300, transitionMs = 500) =>
  ({ look, holdMs, transitionMs, transition: "smooth" }) as const;
const SLOW_BLINK = { initialDelayMs: 4800, minIntervalMs: 6500, maxIntervalMs: 9500, durationMs: 420 };
const BLINK = { initialDelayMs: 2100, minIntervalMs: 2800, maxIntervalMs: 5000, durationMs: 260 };

const QUICK_BLINK = { initialDelayMs: 1200, minIntervalMs: 1800, maxIntervalMs: 3600, durationMs: 220 };

const hop = (look: string, to: number, height: number, holdMs = 760) =>
  ({
    look,
    holdMs,
    transitionMs: 220,
    transition: "snappy",
    hop: { at: 60, ms: 560, height, to },
  }) as const;

const animations = {
  sleeping: {
    playbackMode: "loop",
    steps: [step("eyes-closed", 3600), step("drowsy-closed", 3600), step("sleepy-squint", 3600)],
    blink: SLOW_BLINK,
  },
  waking: {
    playbackMode: "once",
    steps: [
      { ...step("eyes-closed", 2400, 700), autoBlink: false },
      { ...step("cracked-open", 1700, 1000), autoBlink: false, blinkAt: 700, blinkMs: 340 },
      { look: "awake", holdMs: 3000, transitionMs: 420, transition: "snappy" },
    ],
    blink: { initialDelayMs: 1200, minIntervalMs: 1800, maxIntervalMs: 3600, durationMs: 220 },
  },
  happy: {
    playbackMode: "loop",
    steps: [
      hop("joyful-up", 0, 60),
      hop("joyful-wide", -44, 48),
      hop("joyful-wide-right", 44, 48),
      hop("joyful-up", 0, 48),
      hop("joyful-up", 0, 28, 1400),
    ],
    blink: QUICK_BLINK,
  },
  idle: {
    playbackMode: "loop",
    steps: [step("upward-side-glance", 5200, 700), step("upward-left-glance", 5200, 700)],
    blink: { initialDelayMs: 2600, minIntervalMs: 3400, maxIntervalMs: 6200, durationMs: 280 },
  },
  listening: {
    playbackMode: "loop",
    steps: [
      step("attentive-left"),
      { ...step("downward-gaze"), nod: { at: 700, ms: 700, pitch: 4, drop: 2.5 } },
      step("gentle-downward-gaze"),
    ],
    blink: { initialDelayMs: 3200, minIntervalMs: 4800, maxIntervalMs: 7200, durationMs: 240 },
  },
  thinking: {
    playbackMode: "loop",
    steps: [
      step("curious-left"),
      step("angry-left"),
      step("skeptical-left"),
      step("playful-right"),
      step("skeptical-right"),
    ],
    blink: BLINK,
  },
  searching: {
    playbackMode: "loop",
    steps: [
      step("far-right-glance"),
      step("asymmetric-down-right"),
      step("surprised-left"),
      step("wide-down-left"),
      step("wide-downward-gaze"),
      step("asymmetric-up-left"),
    ],
    blink: BLINK,
  },
  working: {
    playbackMode: "loop",
    steps: [
      step("scan-left", 1300, 600),
      step("scan-middle", 1000, 550),
      step("scan-right", 1300, 550),
      step("focus-down", 1800, 600),
      step("scowl", 1500, 450),
    ],
    blink: { initialDelayMs: 2400, minIntervalMs: 3600, maxIntervalMs: 6400, durationMs: 240 },
  },
} satisfies Record<string, Animation>;

export type AnimationKey = keyof typeof animations;

export const library: Library = { looks, animations };

export const DOOR_LIFECYCLE: readonly AnimationKey[] = [
  "sleeping",
  "waking",
  "happy",
  "idle",
  "listening",
  "thinking",
  "searching",
  "working",
];

export const LIFECYCLE_START = DOOR_LIFECYCLE.indexOf("waking");
