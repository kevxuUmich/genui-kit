import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import type { DrawAnswer, DrawnTool, JsonObject } from "../../src/core";
import { TransportError, type DrawTransport } from "../../src/react";
import { drawingProblems } from "../../src/react/drawing/check";
import { useDrawing } from "../../src/react/use-drawing";
import { deferred, type Deferred } from "../schedule";

vi.mock("../../src/react/drawing/check", () => ({ drawingProblems: vi.fn(() => []), LOCKED: "" }));
const check = vi.mocked(drawingProblems);

const tool: DrawnTool = { name: "book_room", description: "Books a room.", schema: { type: "object", properties: { note: { type: "string" } } } };

beforeEach(() => {
  localStorage.clear();
  check.mockReset().mockReturnValue([]);
});

function open(first: { fields?: JsonObject; facts?: JsonObject | null; tool?: DrawnTool } = {}) {
  const answers: Deferred<DrawAnswer>[] = [];
  const draw = vi.fn<DrawTransport["draw"]>(() => {
    const answer = deferred<DrawAnswer>();
    answers.push(answer);
    return answer.promise;
  });
  const onError = vi.fn();
  const hook = renderHook((props: typeof first) => useDrawing(props.tool ?? tool, props.fields ?? { note: "Hi" }, { transport: { draw }, onError, ...(props.facts === undefined ? {} : { facts: props.facts }) }), { initialProps: first });
  const reply = (index: number, html: string) => act(async () => { answers[index]?.resolve({ html }); await answers[index]?.promise; });
  const fail = (index: number, error: Error) => act(async () => { answers[index]?.reject(error); await answers[index]?.promise.catch(() => undefined); });
  return { ...hook, draw, onError, reply, fail, status: () => hook.result.current.status };
}

test("a drawing that passes the check is shown, and saved for the next request", async () => {
  const first = open();
  expect(first.status()).toBe("drawing");
  await first.reply(0, "<b>one</b>");
  expect(first.result.current).toMatchObject({ status: "ready", html: "<b>one</b>", values: { note: "Hi" } });
  const second = open({ fields: { note: "Another" } });
  await act(async () => undefined);
  expect(second.result.current).toMatchObject({ status: "ready", html: "<b>one</b>", values: { note: "Another" } });
  expect(second.draw).not.toHaveBeenCalled();
});

test("problems go back with the drawing that had them", async () => {
  const h = open();
  check.mockReturnValueOnce(["note: it is hidden."]);
  await h.reply(0, "<b>bad</b>");
  expect(h.status()).toBe("drawing");
  expect(h.draw.mock.calls[1]?.[0].previous).toEqual({ html: "<b>bad</b>", problems: ["note: it is hidden."] });
  await h.reply(1, "<b>good</b>");
  expect(h.result.current).toMatchObject({ status: "ready", html: "<b>good</b>" });
});

test("three bad drawings leave the plain rows, and none is saved", async () => {
  check.mockReturnValue(["note: it is hidden."]);
  const h = open();
  for (const index of [0, 1, 2]) await h.reply(index, "<b>bad</b>");
  expect(h.status()).toBe("plain");
  expect(h.draw).toHaveBeenCalledTimes(3);
  expect(localStorage.length).toBe(0);
});

test("a saved drawing is checked against each new request, and redrawn when it no longer fits", async () => {
  await open().reply(0, "<b>one</b>");
  check.mockReturnValueOnce(["note: its text is cut off."]);
  const h = open({ fields: { note: "Much longer" } });
  await act(async () => undefined);
  expect(h.draw.mock.calls[0]?.[0].previous).toEqual({ html: "<b>one</b>", problems: ["note: its text is cut off."] });
  expect(check).toHaveBeenLastCalledWith("<b>one</b>", expect.anything(), { note: "Much longer" });
});

test("nothing is drawn until the facts arrive", async () => {
  const h = open({ facts: null });
  await act(async () => undefined);
  expect([h.status(), h.draw.mock.calls.length]).toEqual(["drawing", 0]);
  h.rerender({ facts: { total: "$45" } });
  expect(h.draw.mock.calls[0]?.[0].tool.fields).toHaveProperty("total");
});

test("a new price checks the card again without drawing it again", async () => {
  const h = open({ facts: { total: "$45" } });
  await h.reply(0, "<b>one</b>");
  check.mockClear();
  h.rerender({ facts: { total: "$90" } });
  await act(async () => undefined);
  expect(check).toHaveBeenCalledExactlyOnceWith("<b>one</b>", expect.anything(), { note: "Hi", total: "$90" });
  expect([h.status(), h.draw.mock.calls.length]).toEqual(["ready", 1]);
});

test("a failed request leaves the plain rows and says why", async () => {
  const h = open();
  const error = new TransportError(501, "unsupported");
  await h.fail(0, error);
  expect(h.status()).toBe("plain");
  expect(h.onError).toHaveBeenCalledExactlyOnceWith("draw", error);
});

test("an answer for a tool the person has left is dropped", async () => {
  const h = open();
  const other = { ...tool, name: "book_desk" };
  h.rerender({ tool: other });
  expect(h.draw.mock.calls.map(([request, { signal }]) => [request.tool.name, signal.aborted])).toEqual([["book_room", true], ["book_desk", false]]);
  await h.reply(0, "<b>room</b>");
  expect(h.status()).toBe("drawing");
  await h.reply(1, "<b>desk</b>");
  expect(h.result.current).toMatchObject({ status: "ready", html: "<b>desk</b>" });
});

test("a browser that cannot save still shows the card", async () => {
  const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  const h = open();
  await h.reply(0, "<b>one</b>");
  expect(h.status()).toBe("ready");
  full.mockRestore();
});
