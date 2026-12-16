import { expect, test } from "vitest";
import { lookups } from "./lookups";

const labels = async (kind: keyof typeof lookups, query: string) => (await lookups[kind](query)).map((candidate) => candidate.label);

test("dana finds both Danas, and a second word narrows it", async () => {
  expect(await labels("contact", "dana")).toEqual(["Dana Lee", "Dana Ortiz"]);
  expect(await labels("contact", "dana o")).toEqual(["Dana Ortiz"]);
  expect(await labels("contact", "nobody")).toEqual([]);
});

test("the q3 deck finds the deck, and team finds #team", async () => {
  expect(await labels("file", "the q3 deck")).toEqual(["Q3 deck.pdf"]);
  expect(await labels("channel", "team")).toEqual(["#team"]);
  expect(await labels("file", "the")).toEqual([]);
});
