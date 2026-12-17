import { expect, test } from "vitest";
import { initialComposer, keyIntent, type KeyInfo } from "../../src/core";
import { config } from "../fixtures/config";
import { TEXT, answer, committedTo, danaLee, decided, opened, run, set, typed } from "./composer-helpers";

const committed = committedTo("send_email");
const openMissing = run(committed, opened("k-1"));
const openComplete = run(openMissing, set({ to: [danaLee], subject: "Q3", body: "Hi" }));
const ghost = run(initialComposer, typed(TEXT), decided(answer("send_email", 0.6)));
const dismissed = run(committed, { type: "dismissed" });
const keyInfo = (key: Partial<KeyInfo> & { key: string }): KeyInfo => ({ mod: false, shift: false, composing: false, popover: false, ...key });

test.each([
  ["IME composition", { key: "Enter", composing: true }, committed, null],
  ["an open popover", { key: "Enter", popover: true }, committed, null],
  ["Enter on a committed card", { key: "Enter" }, committed, "open"],
  ["Enter on an open card that can confirm", { key: "Enter" }, openComplete, "confirm"],
  ["Enter on an open card that cannot yet", { key: "Enter" }, openMissing, null],
  ["Enter on a ghost", { key: "Enter" }, ghost, "send"],
  ["Enter after a dismiss", { key: "Enter" }, dismissed, "send"],
  ["Mod+Enter on a card", { key: "Enter", mod: true }, committed, "sendToAgent"],
  ["Mod+Enter with no card", { key: "Enter", mod: true }, ghost, "send"],
  ["Shift+Enter", { key: "Enter", shift: true }, committed, null],
  ["Esc on a card", { key: "Escape" }, committed, "dismiss"],
  ["Esc with nothing shown", { key: "Escape" }, initialComposer, null],
  ["Tab on a ghost", { key: "Tab" }, ghost, "promote"],
  ["Tab on a card", { key: "Tab" }, committed, null],
] as const)("%s", (_name, key, state, intent) => {
  expect(keyIntent(keyInfo(key), state, config)).toBe(intent);
});
