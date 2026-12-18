/* Copyright (c) 2026 Shapeshift contributors. MIT License. */
import { describe, expect, test } from "vitest";
import {
  DEFAULT_THRESHOLDS,
  changedSubstantially,
  decide,
  fillTarget,
  force,
  initialMemory,
  pinChallenge,
  promote,
  rawState,
  thresholdsFor,
  type DecideMemory,
  type Decision,
  type GenuiConfig,
} from "../../src/core";
import { config } from "../fixtures/config";

const t = DEFAULT_THRESHOLDS;

const INTENTS = [
  "event", "reminder", "todo", "timer", "habit", "color", "split", "expense", "convert", "calc",
  "travel", "poll", "contact", "link", "countdown", "timezone", "random", "goal", "note", "none",
];

function spread(keys: string[], given: Record<string, number>): Record<string, number> {
  const total = Object.values(given).reduce((a, b) => a + b, 0);
  const others = keys.filter((k) => !(k in given));
  const leftover = Math.max(0, 1 - total) / others.length;
  return Object.fromEntries(keys.map((k) => [k, given[k] ?? leftover]));
}

function topOf(probabilities: Record<string, number>): string {
  return Object.entries(probabilities).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

function result(given: Record<string, number>): Decision {
  const probabilities = spread(INTENTS, given);
  return { action: topOf(probabilities), probabilities, source: "model", model: "m-0" };
}

const ACTIONS = [...Object.keys(config.actions), "none"];
const sure = (action: string, p: number): Decision => ({
  action, probabilities: spread(ACTIONS, { [action]: p }), source: "model", model: "m-0",
});
const offline = (p: number): Decision => ({ ...sure("send_email", p), source: "offline", model: "offline" });
const model = (id: string, p: number): Decision => ({ ...sure("send_email", p), model: id });
const committedTo = (action: string): DecideMemory => ({ ui: { kind: "committed", action }, challenger: null, forcedText: null });

function withCommitAt(cfg: GenuiConfig, action: string, commitAt: number): GenuiConfig {
  const spec = cfg.actions[action];
  if (!spec) throw new Error(`no action ${action}`);
  return { ...cfg, actions: { ...cfg.actions, [action]: { ...spec, commitAt } } };
}

const run = (steps: [Record<string, number>, string][], start: DecideMemory = initialMemory) => {
  const states: DecideMemory[] = [];
  let mem = start;
  for (const [p, text] of steps) {
    mem = decide(mem, result(p), text, t);
    states.push(mem);
  }
  return states;
};

describe("rawState thresholds", () => {
  test("none or low confidence → input", () => {
    expect(rawState(result({ none: 0.9 }), t).kind).toBe("input");
    expect(rawState(result({ event: 0.35, todo: 0.1 }), t).kind).toBe("input");
  });
  test("mid confidence → ghost", () => {
    expect(rawState(result({ event: 0.55, todo: 0.2 }), t)).toEqual({ kind: "ghost", action: "event" });
  });
  test("high confidence → committed", () => {
    expect(rawState(result({ timer: 0.82 }), t)).toEqual({ kind: "committed", action: "timer" });
  });
  test("close top two → choose", () => {
    expect(rawState(result({ event: 0.42, reminder: 0.36 }), t)).toEqual({ kind: "choose", options: ["event", "reminder"] });
  });
  test("close but one below floor → not choose", () => {
    expect(rawState(result({ event: 0.3, reminder: 0.2 }), t).kind).toBe("input");
  });
});

describe("hysteresis", () => {
  test("a single challenger blip does not switch a committed card", () => {
    const s = run([
      [{ event: 0.8 }, "dinner with priya friday"],
      [{ reminder: 0.72, event: 0.2 }, "dinner with priya friday 8"],
      [{ event: 0.78 }, "dinner with priya friday 8pm"],
    ]);
    expect(s.map((m) => m.ui)).toEqual([
      { kind: "committed", action: "event" },
      { kind: "committed", action: "event" },
      { kind: "committed", action: "event" },
    ]);
  });

  test("challenger wins twice → switch", () => {
    const s = run([
      [{ event: 0.8 }, "call mom"],
      [{ reminder: 0.74, event: 0.2 }, "call mom remind"],
      [{ reminder: 0.76, event: 0.2 }, "call mom remind me"],
    ]);
    expect(s[1]?.ui).toEqual({ kind: "committed", action: "event" });
    expect(s[2]?.ui).toEqual({ kind: "committed", action: "reminder" });
  });

  test("strong challenger (≥0.85) switches immediately", () => {
    const s = run([
      [{ note: 0.75 }, "a warm sunset"],
      [{ color: 0.9 }, "a warm sunset orange"],
    ]);
    expect(s[1]?.ui).toEqual({ kind: "committed", action: "color" });
  });

  test("alternating challengers never switch", () => {
    const s = run([
      [{ event: 0.8 }, "a"],
      [{ todo: 0.7, event: 0.2 }, "ab"],
      [{ reminder: 0.7, event: 0.2 }, "abc"],
      [{ todo: 0.7, event: 0.2 }, "abcd"],
      [{ reminder: 0.7, event: 0.2 }, "abcde"],
    ]);
    expect(s.every((m) => m.ui.kind === "committed" && m.ui.action === "event")).toBe(true);
  });

  test("committed → input only below 0.30", () => {
    const s = run([
      [{ event: 0.8 }, "dinner friday"],
      [{ none: 0.5, event: 0.35 }, "dinner fr"],
      [{ none: 0.8, event: 0.1 }, "di"],
    ]);
    expect(s[1]?.ui.kind).toBe("committed");
    expect(s[2]?.ui.kind).toBe("input");
  });

  test("clearing text resets", () => {
    const s = run([
      [{ event: 0.8 }, "dinner friday"],
      [{ event: 0.8 }, ""],
    ]);
    expect(s[1]?.ui.kind).toBe("input");
  });

  test("ghost ↔ input flicker is driven purely by thresholds", () => {
    const s = run([
      [{ event: 0.45 }, "dinner"],
      [{ event: 0.5 }, "dinner w"],
      [{ event: 0.72 }, "dinner with"],
    ]);
    expect(s.map((m) => m.ui.kind)).toEqual(["ghost", "ghost", "committed"]);
  });
});

describe("forced actions", () => {
  test("stay locked through small edits, release on big ones", () => {
    let mem = force("poll", "pizza or burgers");
    mem = decide(mem, result({ note: 0.9 }), "pizza or burgers?", t);
    expect(mem.ui).toEqual({ kind: "committed", action: "poll", forced: true });
    mem = decide(mem, result({ note: 0.9 }), "completely different text now", t);
    expect(mem.ui).toEqual({ kind: "committed", action: "note" });
  });
  test("Levenshtein threshold at 30%", () => {
    expect(changedSubstantially("pizza or burgers", "pizza or burger")).toBe(false);
    expect(changedSubstantially("abc", "xyz")).toBe(true);
  });
  test("promote turns ghost into committed", () => {
    const mem = decide(initialMemory, result({ todo: 0.5 }), "milk, eggs", t);
    expect(promote(mem).ui).toEqual({ kind: "committed", action: "todo" });
  });
});

describe("genui-kit's changes", () => {
  test("a pin commits directly, whatever its numbers", () => {
    expect(decide(initialMemory, { ...sure("send_email", 0.2), source: "pin" }, "send an email", t).ui)
      .toEqual({ kind: "committed", action: "send_email" });
  });

  test("thresholds belong to whatever answered", () => {
    const cfg = { ...config, thresholds: { offline: { commitAt: 0.6 }, models: { "m-1": { commitAt: 0.74 } } } };
    expect(thresholdsFor(config, offline(0.62))).toMatchObject({ commitAt: 0.7, calibrated: false });
    expect(thresholdsFor(cfg, offline(0.62))).toMatchObject({ commitAt: 0.6, calibrated: true });
    expect(thresholdsFor(cfg, model("m-1", 0.7))).toMatchObject({ commitAt: 0.74, calibrated: true });
    expect(thresholdsFor(cfg, model("m-2", 0.7))).toMatchObject({ commitAt: 0.7, calibrated: false });
  });

  test("only explicitly configured model names can override the fallback threshold", () => {
    const fallback = { model: { commitAt: 0.9 } };
    const cfg = { ...config, thresholds: { ...fallback, models: { null: { commitAt: 0.5 } } } };
    const expected = { calibrated: false, commitAt: 0.9 };
    expect(thresholdsFor({ ...config, thresholds: fallback }, model("default", 0.7))).toMatchObject(expected);
    expect(thresholdsFor(cfg, { ...model("unknown", 0.7), model: null })).toMatchObject(expected);
    for (const id of ["constructor", "toString", "__proto__"]) expect(thresholdsFor(cfg, model(id, 0.7))).toMatchObject(expected);
  });

  test("an action's own commitAt overrides the model's", () => {
    const cfg = withCommitAt(config, "send_email", 0.8);
    expect(rawState(sure("send_email", 0.75), thresholdsFor(cfg, sure("send_email", 0.75)))).toEqual({ kind: "ghost", action: "send_email" });
  });

  test("the fill follows the answer's own action, never one hysteresis is holding", () => {
    const held = decide(committedTo("send_email"), sure("post_message", 0.75), "email the team", t);
    expect(held.ui).toEqual({ kind: "committed", action: "send_email" });
    expect(fillTarget(held, sure("post_message", 0.75), t)).toBeNull();
    expect(fillTarget(held, sure("send_email", 0.9), t)).toBe("send_email");
  });

  test("only a very sure model contests a pin, and then only with chips", () => {
    expect(pinChallenge("send_email", sure("post_message", 0.9), t)).toEqual(["send_email", "post_message"]);
    expect(pinChallenge("send_email", sure("post_message", 0.8), t)).toBeNull();
  });
});
