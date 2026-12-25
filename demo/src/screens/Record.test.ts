import { expect, test } from "vitest";
import { ranEntry, withUndo, type Entry } from "./Record";

const hold: Entry = { kind: "alone", title: "Held 4 to 5 PM", detail: "Nobody approved this.", meta: "calendar", run: { action: "create_event", key: "hold" }, undo: "ready" };

test("a receipt says how its undo went, and only the one that was undone changes", () => {
  expect(withUndo(hold, "another", "undone")).toBe(hold);
  expect(withUndo(hold, "hold", "undoing")).toEqual({ ...hold, undo: "undoing" });
  expect(withUndo(hold, "hold", "failed")).toMatchObject({ undo: "failed", detail: "The undo may not have finished. Check before you try again." });
  expect(withUndo(hold, "hold", "undone")).toMatchObject({ undo: "undone", detail: "Nobody approved this, and you undid it." });
});

test("an action the person ran keeps its details and is marked undone", () => {
  const ran = ranEntry("create_event", { title: "Deep work" }, "run-1");
  expect(withUndo(ran, "run-1", "undone")).toEqual({ ...ran, undo: "undone", meta: `Undone · ${ran.meta}` });
});
