import type { Candidate } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import { attachmentOf, describe, fileKind, initials, mailEffects, neighbour, recipients, toneOf, windowTitle } from "./logic";

const person = (id: string, label: string): Candidate => ({ id, label, detail: `${id}@company.example`, value: `${id}@company.example` });
const danaLee = person("dana-lee", "Dana Lee");
const sam = person("sam-rivera", "Sam Rivera");
const maya = person("maya-chen", "Maya Chen");
const deck: Candidate = { id: "q3-deck", label: "Q3 deck.pdf", detail: "Finance / Quarterly reviews", value: "q3-deck" };

test("removing a recipient is announced by name", () => {
  expect(describe({ to: [danaLee] }, { to: [danaLee, sam] })).toBe("Removed Sam Rivera");
});

test("removing several, or adding, names everyone it touched", () => {
  expect(describe({ to: [] }, { to: [danaLee, sam] })).toBe("Removed Dana Lee and Sam Rivera");
  expect(describe({ to: [maya] }, { to: [danaLee, sam, maya] })).toBe("Removed Dana Lee and Sam Rivera");
  expect(describe({ to: [danaLee, sam] }, { to: [danaLee] })).toBe("Added Sam Rivera");
  expect(describe({ to: [maya] }, { to: [danaLee] })).toBe("Removed Dana Lee. Added Maya Chen");
});

test("the attachment is announced as it goes and comes", () => {
  expect(describe({ attachment: null }, { attachment: deck })).toBe("Removed Q3 deck.pdf");
  expect(describe({ attachment: deck }, {})).toBe("Attached Q3 deck.pdf");
});

test("typing is not announced, since a screen reader echoes it", () => {
  expect(describe({ subject: "Q3 deck, final" }, { subject: "Q3 deck" })).toBe("");
  expect(describe({ body: "Hi" }, { body: "" })).toBe("");
});

test("recipients and the attachment are read from fields that may hold anything", () => {
  expect(recipients({ to: [danaLee, "dana", { id: 3 }] })).toEqual([danaLee]);
  expect(recipients({ to: "dana" })).toEqual([]);
  expect(recipients({})).toEqual([]);
  expect(attachmentOf({ attachment: deck })).toEqual(deck);
  expect(attachmentOf({ attachment: null })).toBeNull();
  expect(attachmentOf({ attachment: "q3-deck" })).toBeNull();
});

test("focus goes to the next recipient once one is removed, else the one before, else nowhere", () => {
  expect(neighbour(["a", "b", "c"], "b")).toBe("c");
  expect(neighbour(["a", "b", "c"], "c")).toBe("b");
  expect(neighbour(["a"], "a")).toBeNull();
  expect(neighbour(["a", "b"], "z")).toBeNull();
});

test("a person's initials and tone are stable", () => {
  expect(initials("Dana Lee")).toBe("DL");
  expect(initials("priya")).toBe("P");
  expect(initials("Mary Anne de la Cruz")).toBe("MC");
  expect(initials("  ")).toBe("?");
  expect(toneOf("Dana Lee")).toBe(toneOf("Dana Lee"));
  expect(["Dana Lee", "Sam Rivera", "Maya Chen", "Priya Shah", "x"].map(toneOf).every((tone) => tone >= 0 && tone < 6)).toBe(true);
});

test("a file's kind is read from its name", () => {
  expect(fileKind("Q3 deck.pdf")).toBe("PDF");
  expect(fileKind("Q3 review notes.docx")).toBe("DOC");
  expect(fileKind("Budget.xlsx")).toBe("XLS");
  expect(fileKind("Pitch.key")).toBe("KEY");
  expect(fileKind("README")).toBe("FILE");
});

test("the compose window is titled by what it writes", () => {
  expect(windowTitle({ subject: "Re: Launch checklist" })).toBe("Reply");
  expect(windowTitle({ subject: "Q3 deck" })).toBe("New message");
  expect(windowTitle({})).toBe("New message");
});

test("an email reaches the address it goes to, whatever id the recipient claims", () => {
  expect(mailEffects({ to: [danaLee, { ...sam, id: "dana-lee" }] })).toEqual({ reaches: [{ id: "dana-lee@company.example", label: "Dana Lee" }, { id: "sam-rivera@company.example", label: "Sam Rivera" }] });
});
