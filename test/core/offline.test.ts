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

test("leading negations and questions do not trigger a command, even when it is a pin", () => {
  for (const prefix of ["Please, don’t", "DO NOT", "don't", "Could you please not", "How do I", "Did you", "Have you already"]) {
    expect(decide(`${prefix} send an email to Dana?`).action, prefix).toBe("none");
  }
  expect(decide("send an email saying don't send the Q3 deck").action).toBe("send_email");
  expect(decide("tell the team how to do the build").action).toBe("post_message");
});

test("a config can explicitly recognize help requests and negative commands", () => {
  const match = tiny({ help: ["how do I email"], stop: ["do not email"], send: ["email"] });
  expect(match("how can I email Dana?").action).toBe("help");
  expect(match("please don't email Dana").action).toBe("stop");
  expect(match("could you email Dana?").action).toBe("send");
  expect(match("how do I print?").action).toBe("none");
});

test("one word that several actions share is not a match on its own", () => {
  const match = tiny({ event: ["create an event", "lunch friday"], issue: ["create an issue"], leave: ["out friday"], trade: ["invest"] });
  expect(match("create a visualization").action).toBe("none");
  expect(match("friday").action).toBe("none");
  expect(match("create an issue").action).toBe("issue");
  expect(match("event").action).toBe("event");
  expect(match("lunch").action).toBe("event");
  expect(match("invest").action).toBe("trade");
});
