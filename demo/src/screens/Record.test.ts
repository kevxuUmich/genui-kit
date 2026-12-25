import { expect, test } from "vitest";
import { ranEntry, sentEntry, withUndo, type Entry } from "./Record";

const hold: Entry = { kind: "alone", action: "create_event", title: "Held 4 to 5 PM", detail: "Done without asking you.", run: { action: "create_event", key: "hold" }, undo: "ready" };

test("a receipt says how its undo went, and only the one that was undone changes", () => {
  expect(withUndo(hold, "another", "undone")).toBe(hold);
  expect(withUndo(hold, "hold", "undoing")).toEqual({ ...hold, undo: "undoing" });
  expect(withUndo(hold, "hold", "failed")).toMatchObject({ undo: "failed", detail: "The undo may not have finished. Check before you try again." });
  expect(withUndo(hold, "hold", "undone")).toMatchObject({ undo: "undone", detail: "Removed from your calendar." });
});

test("an action the person ran keeps its details and is marked undone", () => {
  const ran = ranEntry("create_event", { title: "Deep work" }, "run-1");
  expect(withUndo(ran, "run-1", "undone")).toEqual({ ...ran, undo: "undone", meta: "Undone" });
});

test("a receipt names the app it touched, and says so when money was only simulated", () => {
  expect(ranEntry("buy_product", { quantity: "1" }, "run-2")).toMatchObject({ action: "buy_product", meta: "Amazon · simulated order" });
  expect(ranEntry("send_email", { subject: "Q3 deck" }, "run-3")).toMatchObject({ action: "send_email", meta: null });
  expect(sentEntry("move standup", null)).toMatchObject({ action: null, title: "“move standup”", detail: "Sent to the agent.", meta: null });
  expect(sentEntry("email dana", { action: "send_email", fields: {}, chosenBy: "person" })).toMatchObject({ action: "send_email", meta: "Your choice: Send an email" });
});
