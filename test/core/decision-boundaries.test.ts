import { expect, test } from "vitest";
import {
  DEFAULT_THRESHOLDS as t, activeAction, changedSubstantially, decide, fillTarget, force, initialMemory,
  levenshtein, pinChallenge, promote, rawState, type Decision,
} from "../../src/core";
import { answer, local } from "./composer-helpers";

const result = (action: string, probabilities: Record<string, number>): Decision => ({ action, probabilities, source: "model", model: "classifier" });

test("confidence exactly at each threshold enters the next state", () => {
  const ui = (p: number) => rawState(answer("send_email", p), t);
  expect(ui(t.inputBelow - 0.001)).toEqual({ kind: "input" });
  expect(ui(t.inputBelow)).toEqual({ kind: "ghost", action: "send_email" });
  expect(ui(t.commitAt - 0.001)).toEqual({ kind: "ghost", action: "send_email" });
  expect(ui(t.commitAt)).toEqual({ kind: "committed", action: "send_email" });
  expect(rawState(result("none", { none: 0.41, mail: 0.3, chat: 0.29 }), t)).toEqual({ kind: "input" });
});

test("a choice needs two actions strictly above the floor and strictly inside the gap", () => {
  const pair = (a: number, b: number) => rawState(result("mail", { chat: b, none: 0.2, mail: a, event: 0.8 - a - b }), { ...t, chooseGap: 0.125 });
  expect(pair(0.375, 0.25)).toEqual({ kind: "input" });
  expect(pair(0.36, 0.25)).toEqual({ kind: "input" });
  expect(pair(0.36, 0.26)).toEqual({ kind: "choose", options: ["mail", "chat"] });
  expect(pair(0.4375, 0.3125)).toEqual({ kind: "ghost", action: "mail" });
  expect(pair(0.4375, 0.313)).toEqual({ kind: "choose", options: ["mail", "chat"] });
  expect(rawState(result("mail", { mail: 0.42, none: 0.41, chat: 0.17 }), t)).toEqual({ kind: "ghost", action: "mail" });
});

test("a commitment resets a challenge on agreement, none, or the override threshold", () => {
  const held = decide(initialMemory, answer("send_email", 0.8), "email", t);
  const challenge = answer("post_message", t.challengerOverride - 0.001);
  const contested = decide(held, challenge, "message", t);
  expect(contested.challenger).toEqual({ action: "post_message", wins: 1 });
  expect(decide(contested, answer("send_email", 0.7), "email", t)).toEqual(held);
  expect(decide(contested, result("none", { none: 0.7, send_email: t.dropBelow }), "hmm", t)).toEqual(held);
  expect(decide(contested, result("none", { none: 0.71, send_email: 0.29 }), "hmm", t)).toEqual(initialMemory);
  const override = answer("post_message", t.challengerOverride);
  expect(decide(held, override, "message", t)).toEqual({ ...initialMemory, ui: { kind: "committed", action: "post_message" } });
  expect(pinChallenge("send_email", override, t)).toEqual(["send_email", "post_message"]);
  expect(pinChallenge("post_message", override, t)).toBeNull();
  expect(pinChallenge("send_email", { ...override, source: "offline" }, t)).toBeNull();
  expect(pinChallenge("send_email", answer("none", 1), t)).toBeNull();
});

test("a ghost can be promoted but only an agreed, committed action can fill", () => {
  const sure = answer("send_email", 0.95);
  const ghost = decide(initialMemory, answer("send_email", 0.5), "message", t);
  const committed = promote(ghost);
  expect(activeAction(ghost.ui)).toBe("send_email");
  expect(activeAction(committed.ui)).toBe("send_email");
  expect(activeAction({ kind: "choose", options: ["a", "b"] })).toBeNull();
  expect(activeAction(initialMemory.ui)).toBeNull();
  expect(promote(committed)).toEqual(committed);
  expect(promote(initialMemory)).toEqual(initialMemory);
  expect(fillTarget(ghost, sure, t)).toBeNull();
  expect(fillTarget(committed, answer("send_email", 0.5), t)).toBeNull();
  expect(fillTarget(committed, sure, t)).toBe("send_email");
  expect(decide(committed, local("post_message", "user"), "message", t).ui).toEqual({ kind: "committed", action: "post_message" });
});

test("a forced choice is held through exactly the configured edit ratio in either direction", () => {
  const original = "abcdefghij";
  const mem = force("send_email", original);
  const other = answer("create_event", 0.99);
  expect(mem.forcedText).toBe(original);
  expect(decide(mem, other, "abc123ghij", t)).toBe(mem);
  expect(decide(mem, other, "abcdef", t).ui).toEqual({ kind: "committed", action: "create_event" });
  expect(decide(mem, other, "abcdefghi", { ...t, forcedChangeRatio: 0 })).not.toBe(mem);
  expect(changedSubstantially("abcdefg", original)).toBe(false);
  expect(changedSubstantially(original, "abcdefg")).toBe(false);
  expect(changedSubstantially(original, "abcdef")).toBe(true);
  expect(changedSubstantially("abc", "abc", 0)).toBe(false);
});

const longText = "tomorrow ".repeat(220);

test.each([
  ["the end", longText + "a", longText + "b", 1],
  ["the start", "a" + longText, "b" + longText, 1],
  ["both ends", "a" + longText + "b", "b" + longText + "a", 2],
  ["the middle", longText + "next" + longText, longText + "last" + longText, 3],
] as const)("edit distance counts changes at %s of a long prompt", (_, from, to, expected) => {
  expect(levenshtein(from, to)).toBe(expected);
});

test.each([
  ["", "", 0], ["", "hi", 2], ["a", "a", 0], ["a", "b", 1], ["ab", "ba", 2],
  ["kitten", "sitting", 3], ["Saturday", "Sunday", 3], ["mississippi", "misisipi", 3],
  ["send to Dana", "send to Sam", 3], ["coffee at 5", "coffee tomorrow at 5", 9],
] as const)("edit distance is symmetric for %j and %j, including with common context", (a, b, expected) => {
  expect(levenshtein(a, b)).toBe(expected);
  expect(levenshtein(b, a)).toBe(expected);
  expect(levenshtein(`draft: ${a} tomorrow`, `draft: ${b} tomorrow`)).toBe(expected);
});

test("weak challengers need enough support to displace the current action, even after repeated wins", () => {
  const held = decide(initialMemory, answer("send_email", 0.95), "message", t);
  const challenge = (top: number, current: number) => result("post_message", {
    post_message: top, send_email: current, create_event: 0.2, none: 0.8 - top - current,
  });
  expect(decide(held, challenge(0.39, 0.29), "changed", t)).toEqual(initialMemory);
  const weak = challenge(t.inputBelow - 0.01, t.dropBelow);
  const first = decide(held, weak, "first", t);
  expect(first).toEqual({ ...held, challenger: { action: "post_message", wins: 1 } });
  expect(decide(first, weak, "second", t)).toEqual({ ...held, challenger: { action: "post_message", wins: 2 } });
  const threshold = challenge(t.inputBelow, 0.2);
  expect(decide(held, threshold, "first", t)).toEqual(first);
  expect(decide(first, threshold, "second", t)).toEqual({ ...initialMemory, ui: { kind: "ghost", action: "post_message" } });
  expect(decide(first, weak, " \t", t)).toEqual(initialMemory);
});

test("local choices commit even with low scores, but none is never a local action", () => {
  const held = decide(initialMemory, answer("send_email", 0.95), "message", t);
  for (const source of ["pin", "user"] as const) {
    const corrected = answer("post_message", 0.45, source);
    const expected = { kind: "committed", action: "post_message" };
    expect(rawState(corrected, t)).toEqual(expected);
    expect(decide(held, corrected, "post instead", t).ui).toEqual(expected);
    expect(rawState(local("none", source), t)).toEqual(initialMemory.ui);
    expect(decide(held, local("none", source), "hello", t)).toEqual(initialMemory);
  }
});

test("an isolated action never offers a second button, and none is skipped when comparing weak alternatives", () => {
  expect(rawState(result("mail", { mail: 1 }), t)).toEqual({ kind: "committed", action: "mail" });
  expect(rawState(result("mail", { mail: 0.36, none: 0.34, chat: 0.3 }), t)).toEqual({ kind: "choose", options: ["mail", "chat"] });
  expect(rawState(result("mail", { mail: 0.35, none: 0.33, chat: 0.2, event: 0.12 }), t)).toEqual(initialMemory.ui);
});
