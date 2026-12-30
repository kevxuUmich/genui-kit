import { createOfflineMatcher, rawState, thresholdsFor, type UiState } from "@kevinxu-cmd/genui-kit";
import { validateConfig } from "@kevinxu-cmd/genui-kit/server";
import { expect, test } from "vitest";
import heldOut from "../genui.eval.json" with { type: "json" };
import { eventQuery } from "../cards/event/logic";
import { channelQuery } from "../cards/message/logic";
import { boardQuery } from "../cards/issue/logic";
import { purchaseQuery } from "../cards/amazon/logic";
import { reviewQuery } from "../cards/pull-request/logic";
import { timeOffQuery } from "../cards/time-off/logic";
import { demoBindings } from "../src/bindings";
import config from "../src/genui.config";
import { EXAMPLES } from "../src/screens/phrases";

const SUGGESTIONS = EXAMPLES.map(({ text, action }) => [text, action] as const);

test("the config validates with the demo's bindings", () => {
  const bindings = demoBindings({ identify: () => null, origins: () => true });
  expect(() => {
    validateConfig(config, { lookup: bindings.lookup ?? {}, context: bindings.context ?? {}, effects: bindings.effects ?? {}, undo: bindings.undo ?? {}, classify: { maxOptions: 255 } });
  }).not.toThrow();
});

test("the message card's context is asked for by channel", () => {
  expect(config.actions.post_message.contextQuery).toBe(channelQuery);
});

test("the event card's context is asked for by week, zone and guests", () => {
  expect(config.actions.create_event.contextQuery).toBe(eventQuery);
});

test("the amazon card's context is asked for by the trimmed item", () => {
  expect(config.actions.buy_product.contextQuery).toBe(purchaseQuery);
});

test("the pull request card's context is asked for by the pull request", () => {
  expect(config.actions.review_pull_request.contextQuery).toBe(reviewQuery);
});

test("the time-off card's context is asked for by the year of From", () => {
  expect(config.actions.request_time_off.contextQuery).toBe(timeOffQuery);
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

test("the issue card's board is asked for once, the same for every issue", () => {
  expect(config.actions.create_issue.contextQuery).toBe(boardQuery);
});
