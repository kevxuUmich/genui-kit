import { expect, test } from "vitest";
import { initialComposer, keyIntent, uncertainRun, type KeyInfo } from "../../src/core";
import { config } from "../fixtures/config";
import { answer, committedTo, danaLee, decided, ghostOf, opened, run, set, typed } from "./composer-helpers";

const committed = () => committedTo("send_email");
const openMissing = () => run(committed(), opened("k-1"));
const openComplete = () => run(openMissing(), set({ to: [danaLee], subject: "Q3", body: "Hi" }));
const ghost = () => ghostOf("send_email", 0.6);
const choose = () => run(initialComposer, typed("tell dana"), decided({
  ...answer("send_email", 0.47), probabilities: { send_email: 0.47, post_message: 0.45, none: 0.08 },
}));
const dismissed = () => run(committed(), { type: "dismissed" });
const running = () => run(openComplete(), { type: "confirmed" });
const uncertain = () => run(running(), { type: "ran", answer: uncertainRun });
const done = () => run(running(), { type: "ran", answer: { ok: true, result: null } });
const keyInfo = (key: Partial<KeyInfo> & { key: string }): KeyInfo => ({ mod: false, shift: false, composing: false, popover: false, ...key });

test.each([
  ["IME composition", { key: "Enter", composing: true }, committed, null],
  ["an open popover", { key: "Enter", popover: true }, committed, null],
  ["Enter on a committed card", { key: "Enter" }, committed, "open"],
  ["Enter on an open card that can confirm", { key: "Enter" }, openComplete, "confirm"],
  ["Enter on an open card that cannot yet", { key: "Enter" }, openMissing, null],
  ["Enter on a ghost", { key: "Enter" }, ghost, "send"],
  ["Enter after a dismiss", { key: "Enter" }, dismissed, "send"],
  ["Enter during execution", { key: "Enter" }, running, null],
  ["Enter checks an uncertain run", { key: "Enter" }, uncertain, "confirm"],
  ["Enter after execution", { key: "Enter" }, done, null],
  ["Enter on blank text", { key: "Enter" }, () => run(initialComposer, typed("  ")), null],
  ["Mod+Enter on a card", { key: "Enter", mod: true }, committed, "sendToAgent"],
  ["Mod+Enter with no card", { key: "Enter", mod: true }, ghost, "send"],
  ["Mod+Enter during execution", { key: "Enter", mod: true }, running, null],
  ["Mod+Enter on an uncertain run", { key: "Enter", mod: true }, uncertain, null],
  ["Shift+Enter", { key: "Enter", shift: true }, committed, null],
  ["Esc on a card", { key: "Escape" }, committed, "dismiss"],
  ["Esc on a ghost", { key: "Escape" }, ghost, "dismiss"],
  ["Esc on a choice", { key: "Escape" }, choose, "dismiss"],
  ["Esc during execution", { key: "Escape" }, running, null],
  ["Esc on a receipt", { key: "Escape" }, done, "dismiss"],
  ["Esc with nothing shown", { key: "Escape" }, () => initialComposer, null],
  ["Tab on a ghost", { key: "Tab" }, ghost, "promote"],
  ["Tab on a choice", { key: "Tab" }, choose, null],
  ["Tab on plain input", { key: "Tab" }, () => initialComposer, null],
  ["Shift+Tab on a ghost", { key: "Tab", shift: true }, ghost, null],
  ["Mod+Tab on a ghost", { key: "Tab", mod: true }, ghost, null],
  ["Tab after dismissing a ghost", { key: "Tab" }, () => run(ghost(), { type: "dismissed" }), null],
  ["other keys on a ghost", { key: "ArrowDown" }, ghost, null],
  ["Tab on a card", { key: "Tab" }, committed, null],
] as const)("%s", (_name, key, state, intent) => {
  expect(keyIntent(keyInfo(key), state(), config)).toBe(intent);
});
