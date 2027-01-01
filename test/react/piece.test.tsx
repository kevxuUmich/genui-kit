import { act, render, screen } from "@testing-library/react";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import type { DesignAnswer, DrawAnswer, DrawnTool, JsonObject, KitLook } from "../../src/core";
import { DrawnCard, TransportError, useDrawnCard, type DesignTransport, type DrawTransport, type DrawnCardProps } from "../../src/react";
import * as checking from "../../src/react/drawing/check";
import * as pages from "../../src/react/drawing/page";
import { deferred, type Deferred } from "../schedule";

const check = vi.spyOn(checking, "pieceProblems");
const page = vi.spyOn(pages, "openPage");

const factsSchema = { properties: { files: { type: "array", items: { properties: { path: {}, lines: { type: "array", items: { properties: { text: {} } } } } } } } };
const tool: DrawnTool = { factsSchema, name: "review", app: "Acme Code", description: "Reviews.", schema: { type: "object", properties: { note: { type: "string" } } } };
const files = [{ path: "src/pay.ts", lines: [{ text: "return;" }] }];
const later = [{ path: "src/address.ts", lines: [{ text: "return last;" }] }];
const answer: DesignAnswer = { parts: { files: "drawn" }, style: { background: "#0d1117" }, complete: true };
const HTML = "<div class=\"own\"></div>";

beforeEach(() => {
  localStorage.clear();
  check.mockReset().mockReturnValue([]);
  page.mockReset().mockImplementation(() => ({ doc: document.implementation.createHTMLDocument(), problems: [] }));
  vi.stubGlobal("ResizeObserver", class { observe = vi.fn(); disconnect = vi.fn(); });
});

afterAll(() => {
  check.mockRestore();
  page.mockRestore();
});

type Props = { facts?: JsonObject; look?: Partial<KitLook>; parts?: DrawnCardProps["parts"]; draws?: boolean };

async function open(first: Props = {}) {
  const answers: Deferred<DrawAnswer>[] = [];
  const draw = vi.fn<DrawTransport["draw"]>(() => {
    const next = deferred<DrawAnswer>();
    answers.push(next);
    return next.promise;
  });
  const onError = vi.fn();
  const design = vi.fn<DesignTransport["design"]>().mockResolvedValue(answer);
  function Shown({ facts = { files }, draws = true, look, parts }: Props) {
    const card = useDrawnCard(tool, { note: "Looks good" }, { transport: { design, ...(draws ? { draw } : {}) }, facts, onError });
    return card.status === "ready" ? <DrawnCard card={card} title="Review" onChange={() => undefined} {...(look ? { look } : {})} {...(parts ? { parts } : {})} /> : null;
  }
  const view = render(<Shown {...first} />);
  await act(async () => undefined);
  const reply = (index: number, html = HTML) => act(async () => { answers[index]?.resolve({ html }); await answers[index]?.promise; });
  const fail = (index: number, error: Error) => act(async () => { answers[index]?.reject(error); await answers[index]?.promise.catch(() => undefined); });
  return { ...view, draw, onError, reply, fail, again: (next: Props) => { view.rerender(<Shown {...next} />); } };
}
const frame = () => document.querySelector<HTMLIFrameElement>("iframe[title=Files]");
const inside = () => (frame() ? page.mock.lastCall?.[3] : undefined);
const list = () => screen.queryByRole("list", { name: "Files" })?.textContent;

test("the plain list shows until the piece is ready, and the request never carries a value", async () => {
  const h = await open();
  expect([frame(), list()]).toEqual([null, "src/pay.tsreturn;"]);
  const sent = JSON.stringify(h.draw.mock.calls[0]?.[0]);
  for (const name of ["Acme Code", "review", "files", "Path", "Text", "#0d1117"]) expect(sent).toContain(name);
  for (const value of ["src/pay.ts", "return;", "Looks good", "note"]) expect(sent).not.toContain(value);
  await h.reply(0);
  expect([inside(), list()]).toEqual([files, undefined]);
  expect(frame()?.getAttribute("sandbox")).toBe("allow-same-origin");
  expect(h.draw).toHaveBeenCalledTimes(1);
});

test("the next card opens with the saved piece and its own values, without asking", async () => {
  const first = await open();
  await first.reply(0);
  first.unmount();
  const h = await open({ facts: { files: later } });
  expect(inside()).toBe(later);
  expect(h.draw).not.toHaveBeenCalled();
});

test("a list too long to check quickly stays plain and asks for nothing", async () => {
  const lines = (count: number) => [{ path: "src/pay.ts", lines: Array.from({ length: count }, () => ({ text: "x" })) }];
  const long = await open({ facts: { files: lines(1000) } });
  expect(list()).toContain("src/pay.ts");
  expect(long.draw).not.toHaveBeenCalled();
  long.unmount();
  const h = await open({ facts: { files: lines(999) } });
  expect(h.draw).toHaveBeenCalledTimes(1);
});

test("a piece that fails the check leaves the list, tells the app why and is not saved", async () => {
  const h = await open();
  check.mockReturnValue(["text: it is hidden."]);
  await h.reply(0);
  expect([frame(), list()]).toEqual([null, "src/pay.tsreturn;"]);
  expect(h.onError).toHaveBeenCalledExactlyOnceWith("draw", new Error("The drawn piece did not pass the check. text: it is hidden."));
  expect(h.draw).toHaveBeenCalledTimes(1);
  h.unmount();
  check.mockReturnValue([]);
  expect((await open()).draw).toHaveBeenCalledTimes(1);
});

test("a saved piece that does not fit the new values is drawn once more", async () => {
  const first = await open();
  await first.reply(0);
  first.unmount();
  check.mockReturnValueOnce(["text: it is cut off by <p>."]);
  const h = await open({ facts: { files: later } });
  expect([list(), h.draw.mock.calls.length, h.onError.mock.calls.length]).toEqual(["src/address.tsreturn last;", 1, 0]);
  await h.reply(0);
  expect(inside()).toBe(later);
});

test("a value that changes while the card is open is checked and shown, without a new request", async () => {
  const h = await open();
  await h.reply(0);
  check.mockClear();
  h.again({ facts: { files: later } });
  expect([inside(), check.mock.calls.length, h.draw.mock.calls.length]).toEqual([later, 1, 1]);
});

test("a request that fails leaves the list and tells the app", async () => {
  const h = await open();
  const error = new TransportError(501, "unsupported");
  await h.fail(0, error);
  expect([frame(), list()]).toEqual([null, "src/pay.tsreturn;"]);
  expect(h.onError).toHaveBeenCalledExactlyOnceWith("draw", error);
  expect(h.draw).toHaveBeenCalledTimes(1);
});

test("a new look asks again, and the answer for the old one is dropped", async () => {
  const h = await open();
  h.again({ look: { background: "#ffffff" } });
  expect(h.draw.mock.calls.map(([{ look }, { signal }]) => [look.ground, signal.aborted])).toEqual([["#0d1117", true], ["#ffffff", false]]);
  await h.reply(0);
  expect(frame()).toBeNull();
  await h.reply(1);
  expect(inside()).toBe(files);
});

test.each<[string, Props]>([
  ["the app cannot draw", { draws: false }],
  ["the list is empty", { facts: { files: [] } }],
  ["the app has its own part for it", { parts: { drawn: () => <b>Mine</b> } }],
])("nothing is asked for when %s", async (_, props) => {
  const h = await open(props);
  expect([h.draw.mock.calls.length, frame()]).toEqual([0, null]);
});

test("a draw denied after the design removes the card", async () => {
  const h = await open();
  await h.fail(0, new TransportError(403, "forbidden"));
  expect(h.container.querySelector(".genui-card")).toBeNull();
});
