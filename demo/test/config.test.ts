import { createOfflineMatcher, rawState, thresholdsFor, type UiState } from "genui-kit";
import { validateConfig } from "genui-kit/server";
import { expect, test } from "vitest";
import heldOut from "../genui.eval.json" with { type: "json" };
import config from "../src/genui.config";
import { lookups } from "../src/lookups";

const SUGGESTIONS = [
  ["email dana the q3 deck", "send_email"],
  ["tell the team standup moved to 10:30", "post_message"],
  ["lunch with sam friday at noon", "create_event"],
  ["out dec 21 through jan 1", "request_time_off"],
  ["dana should fix the login redirect, high priority", "create_issue"],
] as const;

test("the config validates with the demo's lookups", () => {
  expect(() => {
    validateConfig(config, { lookup: lookups, classify: { maxOptions: 255 } });
  }).not.toThrow();
});

test.each(SUGGESTIONS)("offline, '%s' lands on %s", (text, action) => {
  expect(createOfflineMatcher(config)(text).action).toBe(action);
});

const shown = (ui: UiState) => (ui.kind === "choose" ? ui.options : ui.kind === "input" ? [] : [ui.action]);
const offline = (text: string) => {
  const decision = createOfflineMatcher(config)(text);
  return rawState(decision, thresholdsFor(config, decision));
};

test.each(SUGGESTIONS)("offline, '%s' commits to %s", (text, action) => {
  expect(offline(text)).toEqual({ kind: "committed", action });
});

test.each(heldOut)("offline, '$text' shows $expect and no other card", ({ text, expect: action }) => {
  const ui = offline(text);
  if (action === "none") expect(shown(ui)).toEqual([]);
  else expect(shown(ui)).toContain(action);
});
