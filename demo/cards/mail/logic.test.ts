import type { Candidate } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import { attachmentOf, describe, fileKind, initials, mailEffects, neighbour, recipients, toneOf, windowTitle } from "./logic";

const person = (id: string, label: string): Candidate => ({ id, label, detail: `${id}@company.example`, value: `${id}@company.example` });
const noraLee = person("nora-lee", "Nora Lee");
const sam = person("sam-rivera", "Sam Rivera");
const maya = person("maya-chen", "Maya Chen");
const deck: Candidate = { id: "q3-deck", label: "Q3 deck.pdf", detail: "Finance / Quarterly reviews", value: "q3-deck" };

test("removing a recipient is announced by name", () => {
  expect(describe({ to: [noraLee] }, { to: [noraLee, sam] })).toBe("Removed Sam Rivera");
});

test("removing several, or adding, names everyone it touched", () => {
  expect(describe({ to: [] }, { to: [noraLee, sam] })).toBe("Removed Nora Lee and Sam Rivera");
  expect(describe({ to: [maya] }, { to: [noraLee, sam, maya] })).toBe("Removed Nora Lee and Sam Rivera");
  expect(describe({ to: [noraLee, sam] }, { to: [noraLee] })).toBe("Added Sam Rivera");
  expect(describe({ to: [maya] }, { to: [noraLee] })).toBe("Removed Nora Lee. Added Maya Chen");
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
  expect(recipients({ to: [noraLee, "nora", { id: 3 }] })).toEqual([noraLee]);
  expect(recipients({ to: "nora" })).toEqual([]);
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
  expect(initials("Nora Lee")).toBe("NL");
  expect(initials("priya")).toBe("P");
  expect(initials("Mary Anne de la Cruz")).toBe("MC");
  expect(initials("  ")).toBe("?");
  expect(toneOf("Nora Lee")).toBe(toneOf("Nora Lee"));
  expect(["Nora Lee", "Sam Rivera", "Maya Chen", "Priya Shah", "x"].map(toneOf).every((tone) => tone >= 0 && tone < 6)).toBe(true);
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
  expect(mailEffects({ to: [noraLee, { ...sam, id: "nora-lee" }] })).toEqual({ reaches: [{ id: "nora-lee@company.example", label: "Nora Lee" }, { id: "sam-rivera@company.example", label: "Sam Rivera" }] });
});
