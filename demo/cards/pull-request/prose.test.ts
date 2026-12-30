import { expect, test } from "vitest";
import { inviteLimit } from "./fixture";
import { blocksOf } from "./prose";

const text = (value: string) => ({ kind: "text", text: value });

test("a description becomes paragraphs, a picture, a heading and a list", () => {
  const blocks = blocksOf(inviteLimit.description);
  expect(blocks.map(({ kind }) => kind)).toEqual(["paragraph", "paragraph", "picture", "heading", "list"]);
  expect(blocks[1]).toMatchObject({ spans: [{ kind: "text" }, { kind: "code", text: "429" }, { kind: "text" }] });
  expect(blocks[2]).toEqual({ kind: "picture", name: "invite-limit", alt: "The Invite people dialog with the message: Too many invites. Try again in an hour." });
  expect(blocks[3]).toEqual({ kind: "heading", spans: [text("How to test")] });
  expect(blocks[4]).toEqual({ kind: "list", ordered: true, items: [[text("Send 20 invites from the People page.")], [text("Send one more. It is refused with the message above.")]] });
});

test("bullets, bold and wrapped lines are read, and two kinds of list stay apart", () => {
  expect(blocksOf("- one\n  more\n* **two** three\n1. first")).toEqual([
    { kind: "list", ordered: false, items: [[text("one\nmore")], [{ kind: "bold", text: "two" }, text(" three")]] },
    { kind: "list", ordered: true, items: [[text("first")]] },
  ]);
  expect(blocksOf("line one\r\nline two")).toEqual([{ kind: "paragraph", spans: [text("line one\nline two")] }]);
  expect(blocksOf("  \n\n")).toEqual([]);
});

test("blank lines between items keep one list, so its numbers go on", () => {
  expect(blocksOf("1. one\n\n2. two\n\nAfter")).toEqual([
    { kind: "list", ordered: true, items: [[text("one")], [text("two")]] },
    { kind: "paragraph", spans: [text("After")] },
  ]);
});

test.each([
  '<script>alert("x")</script>', "<img src=x onerror=alert(1)>", "[a link](https://example.com)", "an **open mark", "an `open tick", "#482 is related", "-5 degrees",
])("'%s' is plain text", (line) => {
  expect(blocksOf(line)).toEqual([{ kind: "paragraph", spans: [text(line)] }]);
});
