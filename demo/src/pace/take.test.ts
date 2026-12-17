import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import seeded from "../scenes/pace.json";
import { characters } from "../scenes/player";
import { SCENE_MESSAGES } from "../scenes/script";
import { EMPTY, next, paceFile, recorded, sameOrigin } from "./take";

test("each keystroke that grows the message records its gap, the first at 0", () => {
  let take = next(EMPTY, "abc", "a", 1000);
  take = next(take, "abc", "ab", 1130.4);
  take = next(take, "abc", "abc", 1250);
  expect(take).toEqual({ value: "abc", gaps: [0, 130, 120], last: 1250, wrong: false });
});

test("a wrong key spoils the take until the box is cleared, so every gap is a real one", () => {
  let take = next(EMPTY, "abc", "a", 0);
  take = next(take, "abc", "ax", 100);
  expect(take.wrong).toBe(true);
  take = next(take, "abc", "a", 200);
  take = next(take, "abc", "ab", 300);
  expect(take.wrong).toBe(true);
  expect(next(take, "abc", "", 400)).toEqual(EMPTY);
});

test("a paste, or any jump of more than one character, is not typing", () => {
  expect(next(EMPTY, "abc", "ab", 0).wrong).toBe(true);
});

test("a character typed as more than one code unit is still one keystroke", () => {
  expect(next(next(EMPTY, "👍🏽!", "👍🏽", 0), "👍🏽!", "👍🏽!", 90)).toEqual({ value: "👍🏽!", gaps: [0, 90], last: 90, wrong: false });
});

test("a saved take is the scenes' pace, recorded on the recorder's own day, with nothing but the scenes' messages", () => {
  const texts = Object.fromEntries(SCENE_MESSAGES.map((text) => [text, characters(text).map((_, i) => (i === 0 ? 0 : 120))]));
  const lateEvening = new Date(2026, 11, 20, 23, 30);
  const pace = recorded(JSON.stringify({ texts: { ...texts, other: [0] } }), lateEvening);
  expect(pace).toEqual({ source: "recorded", recordedAt: "2026-12-20", texts });
});

test("a take missing a message, short of a gap, or with a gap that is not a time is refused", () => {
  const [first = "", second = ""] = SCENE_MESSAGES;
  const whole = (text: string) => characters(text).map(() => 100);
  expect(() => recorded(JSON.stringify({ texts: { [first]: whole(first) } }), new Date())).toThrow("Every message needs its gaps");
  expect(() => recorded(JSON.stringify({ texts: { [first]: whole(first), [second]: [0, 1] } }), new Date())).toThrow(`The pace for "${second}"`);
  expect(() => recorded(JSON.stringify({ texts: { [first]: whole(first).map(() => -1), [second]: whole(second) } }), new Date())).toThrow("Every message needs its gaps");
});

test("the pace file keeps each message's gaps on one line, as the seeded file does", () => {
  const file = readFileSync(new URL("../scenes/pace.json", import.meta.url), "utf8");
  expect(paceFile(seeded as Parameters<typeof paceFile>[0])).toBe(file);
});

test("only the dev page itself may save a take, never another site the browser has open", () => {
  expect(sameOrigin("http://localhost:5181", "localhost:5181")).toBe(true);
  expect(sameOrigin("https://elsewhere.example", "localhost:5181")).toBe(false);
  expect(sameOrigin("null", "localhost:5181")).toBe(false);
  expect(sameOrigin(undefined, "localhost:5181")).toBe(false);
});
