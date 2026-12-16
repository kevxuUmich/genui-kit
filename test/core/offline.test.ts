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

const tiny = (actions: Record<string, string[]>) =>
  createOfflineMatcher({
    question: "What is the person asking for?",
    none: "None of these",
    actions: Object.fromEntries(
      Object.entries(actions).map(([id, examples]) => [id, { label: id, criterion: id, examples, fields: {} }]),
    ),
  });

test("weekdays, months and numbers each count as one word, so a new date still matches", () => {
  const match = tiny({ event: ["lunch friday at noon"], leave: ["out dec 21"], email: ["email the notes"] });
  expect(match("dinner saturday at 7").action).toBe("event");
  expect(match("away march 3").action).toBe("leave");
});

test("a plural matches its singular", () => {
  const match = tiny({ email: ["email the note"], issue: ["fix the crash"] });
  expect(match("emails").action).toBe("email");
  expect(match("crashes").action).toBe("issue");
});

test("a contraction's lone letters match nothing", () => {
  expect(tiny({ done: ["it's done"] })("what's new").action).toBe("none");
});
