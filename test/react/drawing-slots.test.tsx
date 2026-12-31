import { expect, test } from "vitest";
import { drawnSpec } from "../../src/core";
import { clean, deadControls, wordProblems } from "../../src/react/drawing/clean";
import { bindScope, pictureSites } from "../../src/react/drawing/fill";
import { slotProblems } from "../../src/react/drawing/slots";

const schema = {
  type: "object",
  properties: { room: { type: "string", oneOf: [{ const: "maple", title: "Maple", description: "6 seats" }, { const: "cedar", title: "Cedar" }] }, note: { type: "string" }, invites: { type: "array", items: { type: "string" } } },
};
const facts = { cost: "$45", photo: "https://img.example/a.png", files: [{ path: "a.ts", lines: [{ kind: "add", text: "x" }] }] };
const spec = drawnSpec({ name: "book_room", description: "Books a room.", schema, factsSchema: { type: "object", properties: { files: { type: "array", items: { type: "object", properties: { path: {}, lines: { type: "array", items: { type: "object", properties: { kind: { enum: ["add", "remove"] }, text: {} } } } } } } } } }, { fields: {}, facts });

const ROOM = '<label data-choice="room:maple"><input type="radio"><b data-label></b><i data-detail></i></label><label data-choice="room:cedar"><input type="radio"><b data-label></b></label>';
const FILES = '<div data-each="files"><b data-show="path"></b><p data-each="lines" data-kind=""><i data-show="text"></i></p></div>';
const NAMES = '<ul><li data-each="invites" data-show="."></li></ul>';
const whole = `<div class="card"><b data-show="cost"></b><img data-show="photo">${ROOM}<textarea data-edit="note"></textarea>${NAMES}<button data-tab="files">Files</button><div data-panel="files">${FILES}</div></div>`;

const problems = (html: string) => {
  const drawn = clean(html);
  return [...slotProblems(drawn.body, spec), ...wordProblems(drawn, spec), ...deadControls(drawn)];
};
const swapped = (from: string, to: string) => {
  expect(whole).toContain(from);
  return problems(whole.replace(from, to));
};

test("a whole drawing has no problems", () => {
  expect(problems(whole)).toEqual([]);
});

test.each([
  ["leaves out a field", '<b data-show="cost"></b>', "", 'cost: it is not on the card, so add data-show="cost".'],
  ["leaves out what can be typed", '<textarea data-edit="note"></textarea>', "", 'note: it is not on the card, so add data-edit="note".'],
  ["leaves out a list", NAMES, "", 'invites: it is not on the card, so add data-show="invites".'],
  ["leaves out a part of each item", '<i data-show="text"></i>', "", 'lines: every item also needs data-show="text".'],
  ["leaves out a choice", '<label data-choice="room:cedar"><input type="radio"><b data-label></b></label>', "", 'room: it needs a <label data-choice="room:cedar"> with an <input type="radio">, an empty data-label inside.'],
  ["makes up a choice", "room:cedar", "room:birch", 'data-choice="room:birch": there is no such choice.'],
  ["makes up a field", 'data-show="cost"', 'data-show="toString"', 'data-show="toString": there is nothing called that. Use files, cost, photo, room, note, invites.'],
  ["makes up a list", 'data-each="lines"', 'data-each="rows"', 'data-each="rows": there is no list called that in files.'],
  ["shows a list as one value", FILES, '<p data-show="files"></p>', 'files: it is a list, so use data-each="files".'],
  ["shows a picture as text", '<img data-show="photo">', '<b data-show="photo"></b>', 'photo: it is a picture, so use <img data-show="photo">.'],
  ["lets a fact be changed", '<b data-show="cost"></b>', '<input data-edit="cost">', 'cost: the person cannot change it, so show it as text with data-show="cost".'],
  ["puts an edit on plain text", '<textarea data-edit="note"></textarea>', '<p data-edit="note"></p>', "note: data-edit goes on an <input> or a <textarea>."],
  ["hides what will be sent in a tab", FILES, `${FILES}<b data-show="cost"></b>`, ""],
  ["has a panel nothing opens", '<button data-tab="files">Files</button>', "", 'data-panel="files": nothing opens it, so add a <button data-tab="files">.'],
  ["writes a number", "<ul>", "<p>Only 3 left</p><ul>", 'You wrote "Only 3 left", but only the app writes values.'],
  ["writes a promise where only a screen reader finds it", "<ul>", '<ul aria-label="Free">', 'You wrote "Free", but "free" is not a word you may use.'],
])("a drawing that %s is caught", (_, from, to, problem) => {
  expect(swapped(from, to)).toEqual(problem === "" ? [] : expect.arrayContaining([problem]));
});

test("what will be sent cannot be only in a tab", () => {
  expect(problems(whole.replace(NAMES, "").replace(FILES, `${FILES}${NAMES}`))).toEqual(["invites: keep it in view, outside every data-panel."]);
});

test("the marker is read from the radio too, and an empty tab is dropped", () => {
  const loose = whole.replace('<label data-choice="room:maple"><input type="radio">', '<label><input type="radio" data-choice="room:maple">').replace("</div></div>", '</div><button data-tab="more">Details</button><div data-panel="more"><p>Details</p></div></div>');
  expect(problems(loose)).toEqual([]);
  expect(clean(loose).querySelector('[data-tab="more"],[data-panel="more"]')).toBeNull();
});

test("nothing that runs, loads or leaves survives", () => {
  const drawn = clean('<style>.a{}</style><script>x()</script><embed><form action="//a"><b onclick="x()" data-show="cost" style="color:red"></b></form><a href="//a">Files</a><svg><use href="#i"></use><use href="//a"></use></svg><img src="//a" srcset="//a">');
  expect(drawn.querySelectorAll("script,embed,form,a,[onclick],[src],[srcset],[action]")).toHaveLength(0);
  expect([...drawn.querySelectorAll("use")].map((use) => use.getAttribute("href"))).toEqual(["#i", null]);
  expect(drawn.querySelector("b")?.getAttribute("style")).toBe("color:red");
});

test("lists fill, change and empty in place", () => {
  const root = document.createElement("div");
  root.innerHTML = `${FILES}<p data-show="cost"></p>`;
  const fill = bindScope(root, spec.fields);
  fill({ cost: "<b>$45</b>", files: [{ path: "a.ts", lines: [{ kind: "add", text: "one" }, { kind: "remove", text: "two" }] }, { path: "b.ts", lines: [] }] });
  expect(root.textContent).toBe("a.tsonetwob.ts<b>$45</b>");
  expect([...root.querySelectorAll("[data-kind]")].map((row) => row.getAttribute("data-kind"))).toEqual(["add", "remove"]);
  fill({ cost: 9, files: [{ path: "c.ts", lines: [] }] });
  expect(root.textContent).toBe("c.ts9");
  fill({ cost: null });
  expect(root.textContent).toBe("");
});

test("only the sites the pictures come from are allowed in", () => {
  expect(pictureSites(spec, { photo: "https://img.example/a.png?size=2", note: "https://elsewhere.example/page", files: [{ path: "https://cdn.example:8443/b.webp" }] })).toBe("https://cdn.example:8443 https://img.example");
  expect(pictureSites(spec, { photo: "data:image/png;base64,AA" })).toBe("data:");
  for (const photo of ['https://a.example";script-src/x.png', "javascript:x", "http://a.example/x.png", ""]) expect(pictureSites(spec, { photo })).toBe("'none'");
});
