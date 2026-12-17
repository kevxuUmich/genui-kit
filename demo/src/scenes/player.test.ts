import { normalise } from "genui-kit";
import { expect, test } from "vitest";
import { recordings } from "../recordings/bindings";
import pace from "./pace.json";
import { advance, characters, end, START, still, STUCK_MS, timeline } from "./player";
import { CHAT_SCENE, HOME_SCENE, SCENE_MESSAGES, SCENE_TEXTS, type Pace } from "./script";

const seeded: Pace = { source: "seeded", recordedAt: null, texts: {} };
const ab = timeline([{ type: "type", text: "ab" }, { type: "key", key: "Enter" }], { ...seeded, texts: { ab: [0, 140] } });

test("each character lands at its recorded gap, then the scene's keys and picks follow", () => {
  expect(timeline([{ type: "type", text: "ab" }, { type: "key", key: "Enter" }], { ...seeded, texts: { ab: [0, 140] } }))
    .toEqual([{ at: 0, act: { type: "char", text: "a" } }, { at: 140, act: { type: "char", text: "b" } },
      { at: 140, act: { type: "key", key: "Enter" } }]);
});

test("a text with no recorded pace is a mistake, not a guess", () => {
  expect(() => timeline([{ type: "type", text: "zz" }], seeded)).toThrow('No pace for "zz"');
});

test("a pace with a gap too few or too many is a mistake too", () => {
  expect(() => timeline([{ type: "type", text: "abc" }], { ...seeded, texts: { abc: [0, 90] } })).toThrow('The pace for "abc" has 2 gaps for 3 characters');
});

test("a keystroke is a character as a person sees it, an accent or a skin tone included", () => {
  expect(characters("é👍🏽a")).toEqual(["é", "👍🏽", "a"]);
  expect(timeline([{ type: "type", text: "👍🏽!" }], { ...seeded, texts: { "👍🏽!": [0, 90] } }).map((beat) => beat.act)).toEqual([
    { type: "char", text: "👍🏽" },
    { type: "char", text: "!" },
  ]);
});

test("a wait moves the clock on, and a scene lasts to the end of its last wait", () => {
  const beats = timeline([{ type: "wait", ms: 500 }, { type: "confirm" }, { type: "wait", ms: 900 }], seeded);
  expect(beats.map((beat) => beat.at)).toEqual([0, 500, 500]);
  expect(end(beats)).toBe(1400);
});

test("the clock fires one due beat a frame, and stops at a beat that is not ready until it is", () => {
  let step = advance(ab, START, 16, () => true);
  expect(step.fire).toEqual({ type: "char", text: "a" });
  step = advance(ab, step.clock, 100, () => true);
  expect(step.fire).toBeNull();
  step = advance(ab, step.clock, 30, () => true);
  expect(step.fire).toEqual({ type: "char", text: "b" });
  step = advance(ab, step.clock, 400, () => false);
  expect(step).toMatchObject({ fire: null, done: false, clock: { t: 140, next: 2 } });
  step = advance(ab, step.clock, 16, () => true);
  expect(step.fire).toEqual({ type: "key", key: "Enter" });
  expect(advance(ab, step.clock, 16, () => true).done).toBe(true);
});

test("a beat that never comes ready ends the scene, so it starts again rather than hanging", () => {
  const held = advance(ab, { t: 140, next: 2, held: STUCK_MS - 10 }, 16, () => false);
  expect(held.done).toBe(true);
});

test("under reduced motion a scene is its steps up to the last confirm, typed at once and with no waits", () => {
  expect(still(CHAT_SCENE)).toEqual([
    { at: 0, act: { type: "type", text: SCENE_MESSAGES[0] } },
    { at: 0, act: { type: "key", key: "Enter" } },
    { at: 0, act: { type: "pick", field: "to", label: "Dana Lee" } },
  ]);
  expect(still(HOME_SCENE).map((beat) => beat.act.type)).toEqual(["approve", "type", "key"]);
});

test("every scene's message has a pace", () => {
  for (const steps of [CHAT_SCENE, HOME_SCENE]) expect(() => timeline(steps, pace as Pace)).not.toThrow();
});

test("every text a scene's composer can pause on has a recorded answer, so a scene never falls back to the offline matcher", () => {
  expect(SCENE_TEXTS).toContain("email d");
  expect(SCENE_TEXTS).toContain(SCENE_MESSAGES[1]);
  for (const text of SCENE_TEXTS) expect(recordings.answers[normalise(text)], text).toBeDefined();
  for (const text of SCENE_MESSAGES) expect(Object.keys(recordings.answers[normalise(text)]?.texts ?? {})).not.toHaveLength(0);
});
