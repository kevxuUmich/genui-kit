import { normalise } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import config from "../genui.config";
import { recordings } from "../recordings/bindings";
import { EXAMPLES } from "./phrases";

test("each suggestion has a recording, and together they try every action once", () => {
  const tops = EXAMPLES.map(({ action, text }) => {
    const answer = recordings.answers[normalise(text)];
    expect(answer, text).toBeDefined();
    const ranked = Object.entries(answer?.decision.probabilities ?? {}).sort((a, b) => b[1] - a[1]);
    expect(ranked[0]?.[0]).toBe(action);
    return action;
  });
  expect(tops.sort()).toEqual(Object.keys(config.actions).sort());
});
