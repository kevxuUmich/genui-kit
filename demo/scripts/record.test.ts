import type { Classifier, Writer } from "@kevinxu-cmd/genui-kit/server";
import { rawState, thresholdsFor, type Decision } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import config from "../src/genui.config";
import { recordings } from "../src/recordings/bindings";
import { TENTATIVE_TEXT } from "../src/screens/phrases";
import { record, wordingOf } from "./record";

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

test("an action with nothing to write keeps its decision alone", async () => {
  const sums: Classifier = { maxOptions: 255, classify: () => Promise.resolve({ probabilities: { calculate: 0.98, none: 0.02 }, model: "jev-1" }) };
  const r = await record(["calculate 18% of 245"], { classify: sums, write, now });
  expect(r.answers["calculate 18% of 245"]).toEqual({ decision: { probabilities: { calculate: 0.98, none: 0.02 }, model: "jev-1" } });
});

test("scores are kept as whole percents, without the actions that round to nothing", async () => {
  const exact: Classifier = { maxOptions: 255, classify: () => Promise.resolve({ probabilities: { create_event: 0.9766835, none: 0.0213, calculate: 0.0010324 }, model: "jev-1" }) };
  const r = await record([LUNCH], { classify: exact, write, now });
  expect(r.answers[LUNCH]?.decision.probabilities).toEqual({ create_event: 0.98, none: 0.02 });
});

test("an optional field left blank is a real answer", async () => {
  const away = { probabilities: { request_time_off: 0.95, none: 0.05 }, model: "jev-1" };
  const blank: Writer = { entities: () => Promise.resolve(null), texts: () => Promise.resolve({}) };
  const r = await record(["out dec 21 through jan 1"], { classify: { maxOptions: 255, classify: () => Promise.resolve(away) }, write: blank, now });
  expect(r.answers["out dec 21 through jan 1"]).toEqual({ decision: away, texts: {} });
});

test("a message whose writer fails is refused rather than recorded", async () => {
  const failing: Writer = { ...write, texts: () => Promise.reject(new Error("no credit")) };
  await expect(record([LUNCH], { classify, write: failing, now })).rejects.toThrow(LUNCH);
});

test("a message that opens no card is refused rather than recorded", async () => {
  const none: Classifier = { maxOptions: 255, classify: () => Promise.resolve({ probabilities: { create_event: 0.1, none: 0.9 }, model: "jev-1" }) };
  await expect(record([LUNCH], { classify: none, write, now })).rejects.toThrow(LUNCH);
});

test("a message the writer leaves without words is refused rather than recorded", async () => {
  const silent: Writer = { entities: () => Promise.resolve(null), texts: () => Promise.resolve({}) };
  await expect(record([LUNCH], { classify, write: silent, now })).rejects.toThrow(LUNCH);
});

const AGAIN = "Run `npm run build && node --import jiti/register --env-file=demo/.dev.vars demo/scripts/record.ts` and check both scenes.";

test("the stored answers were recorded with the wording the demo asks with now", () => {
  expect(recordings.wording, `The demo's actions changed after its answers were recorded. ${AGAIN}`).toBe(wordingOf(config));
  expect(wordingOf({ ...config, question: "Which one?" })).not.toBe(wordingOf(config));
});

test("the tentative example's stored answer is a suggestion, not a card", () => {
  const { model, probabilities } = recordings.answers[TENTATIVE_TEXT]?.decision ?? { model: "", probabilities: {} };
  const stored: Decision = { action: "send_email", probabilities, source: "model", model };
  expect(rawState(stored, thresholdsFor(config, stored)), "Pick a TENTATIVE_TEXT the model scores between inputBelow and commitAt.").toEqual({ kind: "ghost", action: "send_email" });
});
