import { expect, test } from "vitest";
import {
  COLUMNS,
  EDGE_PX,
  SCROLL_PX,
  TILT_DEG,
  boardQuery,
  contextFor,
  describe,
  edgeScroll,
  lifted,
  moveColumn,
  moveWithin,
  placeOf,
  tilt,
  type BoardContext,
  type BoardIssue,
} from "./logic";

const issue = (id: string, status: string): BoardIssue => ({ id, title: `Issue ${id}`, status, priority: null, assignee: null });
const context: BoardContext = {
  columns: COLUMNS,
  issues: [issue("ENG-1", "todo"), issue("ENG-2", "todo"), issue("ENG-3", "prog"), issue("ENG-4", "done")],
  nextId: "ENG-142",
};

test("the columns are Todo, In progress, In review and Done", () => {
  expect(COLUMNS).toEqual([
    { id: "todo", label: "Todo" },
    { id: "prog", label: "In progress" },
    { id: "rev", label: "In review" },
    { id: "done", label: "Done" },
  ]);
});

test("Right moves the issue to the next column, at its top, and stops at Done", () => {
  expect(moveColumn({ status: "todo", position: 2 }, 1, COLUMNS)).toEqual({ status: "prog", position: 0 });
  expect(moveColumn({ status: "done", position: 0 }, 1, COLUMNS)).toEqual({ status: "done", position: 0 });
});

test("Left moves it back a column, at its top, and stops at Todo", () => {
  expect(moveColumn({ status: "rev", position: 1 }, -1, COLUMNS)).toEqual({ status: "prog", position: 0 });
  expect(moveColumn({ status: "todo", position: 1 }, -1, COLUMNS)).toEqual({ status: "todo", position: 1 });
});

test("a status the board does not have is read as its first column", () => {
  expect(moveColumn({ status: "backlog" }, 1, COLUMNS)).toEqual({ status: "prog", position: 0 });
  expect(placeOf({}, context)).toEqual({ status: "todo", position: 0 });
});

test("Up and Down reorder within the column and stop at its ends", () => {
  expect(moveWithin({ status: "todo", position: 0 }, 1, context)).toEqual({ position: 1 });
  expect(moveWithin({ status: "todo", position: 2 }, -1, context)).toEqual({ position: 1 });
  expect(moveWithin({ status: "todo", position: 0 }, -1, context)).toEqual({ position: 0 });
  expect(moveWithin({ status: "todo", position: 2 }, 1, context)).toEqual({ position: 2 });
  expect(moveWithin({ status: "rev", position: 0 }, 1, context)).toEqual({ position: 0 });
});

test("a place past the column's end, or not a whole number, is held to the column", () => {
  expect(placeOf({ status: "prog", position: 7 }, context)).toEqual({ status: "prog", position: 1 });
  expect(placeOf({ status: "prog", position: 0.5 }, context)).toEqual({ status: "prog", position: 0 });
  expect(placeOf({ status: "prog", position: "1" }, null)).toEqual({ status: "prog", position: 0 });
});

test("a drag lifts only past 4px", () => {
  expect(lifted(3, 2)).toBe(false);
  expect(lifted(4, 0)).toBe(true);
  expect(lifted(0, -4)).toBe(true);
});

test("the tilt follows velocity and never passes 3 degrees", () => {
  expect(tilt(0)).toBe(0);
  expect(tilt(0.25)).toBeCloseTo(1.5);
  expect(tilt(-0.25)).toBeCloseTo(-1.5);
  expect(tilt(4)).toBe(TILT_DEG);
  expect(tilt(-4)).toBe(-TILT_DEG);
});

test("the board scrolls 14px a frame within 40px of its edge", () => {
  expect(EDGE_PX).toBe(40);
  expect(SCROLL_PX).toBe(14);
  expect(edgeScroll(100, 100, 500)).toBe(-14);
  expect(edgeScroll(139, 100, 500)).toBe(-14);
  expect(edgeScroll(140, 100, 500)).toBe(0);
  expect(edgeScroll(460, 100, 500)).toBe(0);
  expect(edgeScroll(461, 100, 500)).toBe(14);
  expect(edgeScroll(40, 100, 500)).toBe(-14);
  expect(edgeScroll(700, 100, 500)).toBe(14);
});

test("a move is announced with its column and place", () => {
  expect(describe({ status: "prog", position: 0 }, { status: "todo", position: 0 }, context)).toBe("In progress, 1 of 2.");
  expect(describe({ position: 1 }, { status: "todo", position: 0 }, context)).toBe("Todo, 2 of 3.");
  expect(describe({ status: "rev", position: 0 }, { status: "todo", position: 0 })).toBe("In review, 1 of 1.");
  expect(describe({ title: "Fix it" }, { status: "todo", position: 0 }, context)).toBe("");
});

test("the board is asked for once, whatever the fields", () => {
  expect(boardQuery()).toEqual({ board: "ENG" });
});

test("only a board with columns, issues and the next key is read as the context", () => {
  expect(contextFor(context)).toEqual(context);
  expect(contextFor({ columns: COLUMNS, issues: [{ id: "ENG-1" }], nextId: "ENG-142" })).toBeNull();
  expect(contextFor(null)).toBeNull();
  expect(contextFor(undefined)).toBeNull();
});
