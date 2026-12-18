import { expect, expectTypeOf, test } from "vitest";
import { keepCorrection, resolveLocal } from "../../src/core/corrections";
import { normalise } from "../../src/core/normalise";
import { matchPin } from "../../src/core/pins";
import type { Candidate, FieldsOf } from "../../src/core/types";
import { config } from "../fixtures/config";

test("normalise lowercases, trims, collapses whitespace and drops trailing punctuation", () => {
  expect(normalise("  Email  Dana the Q3 deck!! ")).toBe("email dana the q3 deck");
  expect(normalise("Café?")).toBe("café");
});

test("a pin matches at the start of the message, as whole words", () => {
  expect(matchPin(config, "Send an email to Dana")).toBe("send_email");
  expect(matchPin(config, "send an emailer")).toBeNull();
  expect(matchPin(config, "please send an email")).toBeNull();
});

test("a correction needs three words, replaces its own text, and keeps the newest 200", () => {
  expect(keepCorrection([], "email dana", "send_email", 1)).toEqual([]);
  const full = Array.from({ length: 200 }, (_, i) => ({ text: `phrase number ${String(i)}`, action: "send_email", savedAt: i }));
  const kept = keepCorrection(full, "tell the team", "post_message", 999);
  expect(kept).toHaveLength(200);
  expect(kept.some((c) => c.text === "phrase number 0")).toBe(false);
});

test("the person's correction wins over a pin, and both answer at once", () => {
  const list = [{ text: "send an email to dana", action: "post_message", savedAt: 1 }];
  expect(resolveLocal(config, list, "Send an email to Dana")).toMatchObject({ action: "post_message", source: "user" });
  expect(resolveLocal(config, [], "send an email to dana")).toMatchObject({ action: "send_email", source: "pin" });
});

test("FieldsOf types each kind of field", () => {
  expectTypeOf<FieldsOf<typeof config.actions.send_email>>()
    .toEqualTypeOf<{ to?: Candidate[]; attachment?: Candidate | null; subject?: string; body?: string }>();
});

test("a stored correction to an action the config does not have is ignored, even one named like a built-in", () => {
  const list = ["constructor", "toString"].map((action, i) => ({ text: "ping the team about lunch", action, savedAt: i }));
  expect(resolveLocal(config, list, "ping the team about lunch")).toBeNull();
});
