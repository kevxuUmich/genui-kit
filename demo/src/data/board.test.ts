import { expect, test } from "vitest";
import { fixture } from "../../cards/issue/fixture";
import { boardContext } from "./board";

test("the ENG board answers its four columns, its issues and the next key", () => {
  const board = boardContext({ board: "ENG" });
  expect(board?.columns.map((column) => column.id)).toEqual(["todo", "prog", "rev", "done"]);
  expect(board?.nextId).toBe("ENG-142");
  expect(new Set(board?.issues.map((issue) => issue.status))).toEqual(new Set(["todo", "prog", "rev", "done"]));
});

test("another board, or a query that is not one, answers nothing", () => {
  expect(boardContext({ board: "OPS" })).toBeNull();
  expect(boardContext(null)).toBeNull();
});

test("the card's fixture carries the board the binding answers", () => {
  expect(fixture.context).toEqual(boardContext({ board: "ENG" }));
});
