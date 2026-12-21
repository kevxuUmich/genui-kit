import { expect, test } from "vitest";
import { people } from "../data/people";
import { portraitFor } from "./index";

test("each demo identity has its own photo, including the second Sam and the long name fixture", () => {
  const names = [...people.map(({ label }) => label), "Sam Chen", "Alex", "Alexandra VillanuevaMontgomeryHarrington", "Guest", "Dana"];
  const photos = names.map(portraitFor);
  expect(new Set(photos).size).toBe(names.length);
  for (const photo of photos) expect(photo).toMatch(/\.jpg$|^data:image\/jpeg/u);
});

test("contact handles and short names resolve to the same person across tools", () => {
  for (const person of people) {
    expect(portraitFor("@" + person.id)).toBe(portraitFor(person.label));
    expect(portraitFor(person.detail)).toBe(portraitFor(person.label));
  }
  expect(portraitFor(" sam ")).toBe(portraitFor("Sam Rivera"));
  expect(portraitFor("@MAYA")).toBe(portraitFor("Maya Chen"));
  expect(portraitFor("Priya")).toBe(portraitFor("Priya Shah"));
});

test("custom names have stable individual avatars separate from the guest account", () => {
  expect(portraitFor("Jordan Kim")).toBe(portraitFor("@jordan.kim"));
  expect(portraitFor("Jordan Kim")).not.toBe(portraitFor("Jordan Park"));
  expect(portraitFor("Jordan Kim")).not.toBe(portraitFor(""));
});
