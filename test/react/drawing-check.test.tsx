import { expect, test } from "vitest";
import { drawnSpec, type DrawnItems } from "../../src/core";
import { clean, wordProblems } from "../../src/react/drawing/clean";
import { fillList } from "../../src/react/drawing/fill";
import { listProblems, looseProblems } from "../../src/react/drawing/marks";

const schema = { type: "object", properties: { files: { type: "array", items: { type: "object", properties: { path: {}, seen: { type: "boolean", title: "Seen" }, lines: { type: "array", items: { type: "object", properties: { kind: { enum: ["add", "remove"] }, text: {} } } } } } } } };
const files = [{ path: "a.ts", seen: true, lines: [{ kind: "add", text: "one" }, { kind: "remove", text: "  two" }] }, { path: "b.ts", seen: false, lines: [] }];
const items: DrawnItems = drawnSpec({ name: "review", description: "Reviews.", schema: {}, factsSchema: schema }, { fields: {}, facts: { files } }).fields["files"]?.items ?? {};
const FILES = '<div data-each="files" data-seen=""><b data-show="path"></b><p data-each="files/lines" data-kind=""><i data-show="text"></i></p></div>';

const problems = (html: string) => {
  const drawn = clean(html);
  return [...listProblems(drawn.body, "files", items), ...looseProblems(drawn.body), ...wordProblems(drawn)];
};

test("a whole piece has no problems, and symbols are allowed", () => {
  expect(problems(`<style>.own{}</style><div class="own"><i>+</i>${FILES}</div>`)).toEqual([]);
});

test.each([
  ["leaves out the list", FILES, "", 'files: it needs one data-each="files".'],
  ["has the list twice", FILES, FILES + FILES, 'files: it needs one data-each="files".'],
  ["leaves out a part of each item", '<i data-show="text"></i>', "", 'files/lines: every item needs data-show="text".'],
  ["leaves out a state", ' data-kind=""', "", 'files/lines: every item needs data-kind="".'],
  ["leaves out a list inside each item", '<p data-each="files/lines" data-kind=""><i data-show="text"></i></p>', "", 'files/lines: it needs one data-each="files/lines".'],
  ["makes up a value", 'data-show="path"', 'data-show="toString"', 'files: it has a mark for "toString", which is not in it.'],
  ["puts a value outside the items", FILES, `${FILES}<p><u data-show="path"></u></p>`, "A value is outside the items, so nothing fills it."],
  ["shows a list as one value", '<b data-show="path"></b>', '<b data-show="path"></b><b data-show="lines"></b>', 'files: it has a mark for "lines", which is not in it.'],
  ["writes a number", FILES, `<p>Only 3 left</p>${FILES}`, 'It writes "Only 3 left", and only the app writes words.'],
  ["writes where only a screen reader finds it", "<b ", '<b aria-label="Free" ', 'It writes "Free", and only the app writes words.'],
])("a piece that %s is caught", (_, from, to, problem) => {
  expect(FILES).toContain(from);
  expect(problems(FILES.replace(from, to))).toContain(problem);
});

test("the app writes a value's name where the piece asks for it, and only before a bare number", () => {
  const rows: DrawnItems = { number: { label: "Row" }, seat: { label: "Seat" }, line: { label: "Number" } };
  const root = document.createElement("div");
  root.innerHTML = '<p data-each="rows"><b data-show="number" data-named></b><i data-show="seat" data-named></i><u data-show="line" data-named></u></p>';
  fillList(root.querySelector("[data-each]") as HTMLElement, "rows", rows, [{ number: 14, seat: "A", line: 21 }, { number: "15", seat: null }]);
  expect(root.textContent.trim().split(/\s+/u).join(" ")).toBe("Row 14 A 21 Row 15");
});

test("nothing that runs, loads, leaves or takes input survives", () => {
  const drawn = clean('<style>.a{}</style><script>x()</script><embed><button>x</button><input><form action="//a"><b onclick="x()" tabindex="0" style="color:red"></b></form><a href="//a">Files</a><svg><use href="#i"></use><use href="//a"></use></svg><img src="//a" srcset="//a">');
  expect(drawn.querySelectorAll("script,embed,form,a,img,button,input,[onclick],[tabindex],[src],[srcset],[action]")).toHaveLength(0);
  expect([...drawn.querySelectorAll("use")].map((use) => use.getAttribute("href"))).toEqual(["#i", null]);
  expect(drawn.querySelector("b")?.getAttribute("style")).toBe("color:red");
});

test("a list inside a list of the same name is filled with its own items", () => {
  const seats: DrawnItems = { number: { label: "Row" }, seats: { label: "Seats", items: { id: { label: "Seat" } } } };
  const root = document.createElement("div");
  root.innerHTML = '<div data-each="seats"><b data-show="number"></b><i data-each="seats/seats"><u data-show="id"></u></i></div>';
  expect(listProblems(root, "seats", seats)).toEqual([]);
  fillList(root.querySelector("[data-each]") as HTMLElement, "seats", seats, [{ number: 14, seats: [{ id: "A" }, { id: "B" }] }, { number: 15, seats: [{ id: "A" }] }]);
  expect(root.textContent.replaceAll(" ", "")).toBe("14AB15A");
});

test("every item is filled as text, with its state marked for the eye and said for a screen reader", () => {
  const root = document.createElement("div");
  root.innerHTML = FILES;
  fillList(root.querySelector("[data-each]") as HTMLElement, "files", items, [...files, { path: "<b>c</b>", seen: null }]);
  expect([...root.querySelectorAll("[data-show]")].map(({ textContent }) => textContent)).toEqual(["a.ts", "one", "  two", "b.ts", "<b>c</b>"]);
  expect([...root.querySelectorAll("[data-kind]")].map((row) => [row.getAttribute("data-kind"), row.firstElementChild?.textContent])).toEqual([["add", "Add "], ["remove", "Remove "]]);
  expect([...root.children].map((file) => [file.getAttribute("data-seen"), file.firstElementChild?.textContent])).toEqual([["true", "Seen: Yes "], ["false", "Seen: No "], ["null", "<b>c</b>"]]);
});
