import type { Classifier, Writer } from "genui-kit/server";
import { expect, test } from "vitest";
import { record } from "./record";

const LUNCH = "lunch with sam friday at noon";
const now = new Date("2026-12-20T12:00:00Z");
const decision = { probabilities: { create_event: 0.97, none: 0.03 }, model: "jev-1" };
const classify: Classifier = { maxOptions: 255, classify: () => Promise.resolve(decision) };
const write: Writer = {
  entities: ({ fields }) => Promise.resolve(Object.fromEntries(fields.map(({ name }) => [name, name === "guests" ? ["sam"] : []]))),
  texts: ({ fields }) => Promise.resolve(Object.fromEntries(fields.map(({ name }) => [name, name === "title" ? "Lunch with Sam" : ""]))),
};

test("a recording keeps each message's decision and words, with the model ids and the date, and no parsed values", async () => {
  const r = await record([LUNCH], { classify, write, now });
  expect(r).toMatchObject({ source: "recorded", recordedAt: "2026-12-20", models: { decide: "jev-1", write: "claude-haiku-5-5" } });
  expect(r.answers[LUNCH]).toEqual({ decision, entities: { guests: ["sam"] }, texts: { title: "Lunch with Sam" } });
  expect(JSON.stringify(r)).not.toContain("2026-12-25T12:00");
});

test("a text a scene only passes through keeps its decision and no words", async () => {
  const r = await record([LUNCH], { classify, write, now }, ["lunch with", LUNCH]);
  expect(r.answers["lunch with"]).toEqual({ decision });
  expect(r.answers[LUNCH]).toHaveProperty("texts.title", "Lunch with Sam");
});

test("a message the writer leaves without words is refused rather than recorded", async () => {
  const silent: Writer = { entities: () => Promise.resolve(null), texts: () => Promise.resolve({}) };
  await expect(record([LUNCH], { classify, write: silent, now })).rejects.toThrow(LUNCH);
});
