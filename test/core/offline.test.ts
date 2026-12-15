import { expect, test } from "vitest";
import { createOfflineMatcher } from "../../src/core";
import { config } from "../fixtures/config";

const decide = createOfflineMatcher(config);

test("it picks the action whose examples, pins and criterion the words overlap most", () => {
  expect(decide("email dana the q3 deck").action).toBe("send_email");
  expect(decide("lunch with sam friday at noon").action).toBe("create_event");
});

test("short or unclear text is none", () => {
  expect(decide("").action).toBe("none");
  expect(decide("hm").action).toBe("none");
});

test("its answer has every action and none, sums to 1, and says it was offline", () => {
  const d = decide("tell the team standup moved");
  expect(Object.keys(d.probabilities).sort()).toEqual(["create_event", "none", "post_message", "send_email"]);
  expect(Object.values(d.probabilities).reduce((a, b) => a + b)).toBeCloseTo(1, 9);
  expect(d).toMatchObject({ source: "offline", model: "offline" });
});
