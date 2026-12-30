import { expect, test } from "vitest";
import { flowRows, type FlowLink, type FlowRow } from "../../src/core";

const links = (...all: string[]): FlowLink[] => all.map((one) => {
  const [from = "", answer = "", to = ""] = one.split(/ -(?:\[(.*)\])?> /u);
  return { from, answer, to, detail: `about ${to}` };
});
const placed = (rows: FlowRow[] | null) => rows?.map(({ boxes }) => boxes.map(({ label, at }) => `${label} ${String(at)}`));
const arrows = (rows: FlowRow[] | null) => rows?.map((row) => row.arrows.map(({ from, to, answer }) => `${String(from)}>${String(to)}${answer && ` ${answer}`}`));
const leaving = (rows: FlowRow[] | null, name: string) => rows?.flatMap(({ boxes }) => boxes).find(({ label }) => label === name)?.goes.map(({ to, how }) => `${how} ${to}`);

test("a chain is one box to a row, down the middle", () => {
  const rows = flowRows(links("A -> B", "B -> C"));
  expect(placed(rows)).toEqual([["A 0.5"], ["B 0.5"], ["C 0.5"]]);
  expect(arrows(rows)).toEqual([["0.5>0.5"], ["0.5>0.5"], []]);
  expect(rows?.map(({ boxes }) => boxes.map(({ detail }) => detail))).toEqual([[""], ["about B"], ["about C"]]);
});

test("a question puts its answers side by side, and what follows one stays under it", () => {
  const rows = flowRows(links("Search -> Similar?", "Similar? -[Yes]> Reuse", "Similar? -[No]> Ask", "Ask -> Store"));
  expect(placed(rows)).toEqual([["Search 0.5"], ["Similar? 0.5"], ["Reuse 0.25", "Ask 0.75"], ["Store 0.75"]]);
  expect(arrows(rows)?.slice(1)).toEqual([["0.5>0.25 Yes", "0.5>0.75 No"], ["0.75>0.75"], []]);
  const boxes = rows?.flatMap((row) => row.boxes) ?? [];
  expect(boxes.filter(({ asks }) => asks).map(({ label }) => label)).toEqual(["Similar?"]);
  expect(boxes.filter(({ ends }) => ends).map(({ label }) => label)).toEqual(["Reuse", "Store"]);
});

test("a link that goes back to an earlier step is named, and never drawn as an arrow", () => {
  const rows = flowRows(links("Read -> Cold?", "Cold? -[Yes]> Heat", "Cold? -[No]> Rest", "Heat -> Read", "Rest -> Read"));
  expect(placed(rows)).toEqual([["Read 0.5"], ["Cold? 0.5"], ["Heat 0.25", "Rest 0.75"]]);
  expect(arrows(rows)?.at(-1)).toEqual([]);
  expect(leaving(rows, "Heat")).toEqual(["back Read"]);
  expect(rows?.[0]?.boxes[0]?.detail).toBe("");
});

test("a box sits below every box that leads to it, and a link that passes a row is named", () => {
  const rows = flowRows(links("Mail -> Known?", "Known? -[Yes]> Inbox", "Known? -[No]> Scan", "Scan -> Spam?", "Spam? -[Yes]> Junk", "Spam? -[No]> Inbox"));
  expect(placed(rows)?.at(-1)).toEqual(["Inbox 0.25", "Junk 0.75"]);
  expect(leaving(rows, "Known?")).toEqual(["on Inbox", "arrow Scan"]);
  expect(leaving(rows, "Spam?")).toEqual(["arrow Junk", "arrow Inbox"]);
});

test("two answers that meet again in one box are both drawn", () => {
  const rows = flowRows(links("A -[1]> B", "A -[2]> C", "B -> D", "C -> D"));
  expect(arrows(rows)?.[1]).toEqual(["0.25>0.5", "0.75>0.5"]);
});

test("arrows that would run together are not both drawn, and every box keeps one", () => {
  const rows = flowRows(links("A -[1]> B", "A -[2]> C", "B -> D", "C -[x]> D", "C -[y]> E"));
  expect(placed(rows)?.[2]).toEqual(["D 0.25", "E 0.75"]);
  expect(arrows(rows)?.[1]).toEqual(["0.25>0.25", "0.75>0.75 y"]);
  expect(leaving(rows, "C")).toEqual(["on D", "arrow E"]);
});

test("a box that leads to itself repeats, and the rest of the flow is still drawn", () => {
  const rows = flowRows(links("A -> B", "B -[Not yet]> B", "B -[Ready]> C"));
  expect(placed(rows)).toEqual([["A 0.5"], ["B 0.5"], ["C 0.5"]]);
  expect(leaving(rows, "B")).toEqual(["back B", "arrow C"]);
});

test("a second start that leads into the flow sits right above the box it joins", () => {
  const rows = flowRows(links("Sea -> Vapor", "Plants -> Vapor", "Vapor -> Clouds", "Wind -> Clouds", "Clouds -> Sea"));
  expect(placed(rows)).toEqual([["Sea 0.25", "Plants 0.75"], ["Vapor 0.25", "Wind 0.75"], ["Clouds 0.5"]]);
  expect(arrows(rows)).toEqual([["0.25>0.25", "0.75>0.25"], ["0.25>0.5", "0.75>0.5"], []]);
  expect(leaving(rows, "Clouds")).toEqual(["back Sea"]);
});

test("a second start that also repeats itself still sits above the box it joins", () => {
  const rows = flowRows(links("A -> B", "B -> C", "Poll -> C", "Poll -[Nothing yet]> Poll"));
  expect(placed(rows)).toEqual([["A 0.5"], ["B 0.25", "Poll 0.75"], ["C 0.5"]]);
  expect(leaving(rows, "Poll")).toEqual(["arrow C", "back Poll"]);
});

test.each([
  ["some arrows never join the others", ["A -> B", "C -> D"]],
  ["four boxes would sit side by side", ["A -[1]> B", "A -[2]> C", "A -[3]> D", "A -[4]> E"]],
  ["two arrows join the same two boxes", ["A -[1]> B", "A -[2]> B"]],
])("a flow is not laid out when %s", (_, all) => {
  expect(flowRows(links(...all))).toBeNull();
});

test("nothing is laid out for no arrows", () => {
  expect(flowRows([])).toBeNull();
});
