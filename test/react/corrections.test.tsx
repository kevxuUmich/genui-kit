import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Correction } from "../../src/core";
import { localCorrections, useCorrections } from "../../src/react";
import { deferred } from "../schedule";
import { advance, fakeStore, fakeTransport, flush, renderComposer, settle, TEXT } from "./fakes";

const PHRASE = "ping the team about lunch";
const who = { org: "o1", user: "u1" };

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

test("useCorrections lists the person's corrections and removes one", async () => {
  const store = localCorrections({ org: "o1", user: "u1" });
  await store.save("email dana the q3 deck", "send_email");
  await store.save("ping the team now", "post_message");
  const { result } = renderHook(() => useCorrections(store));
  await flush();
  expect(result.current.list.map(({ text }) => text)).toEqual(["email dana the q3 deck", "ping the team now"]);
  const { remove } = result.current;
  await act(() => remove("Email dana the Q3 deck."));
  expect(result.current.list.map(({ text }) => text)).toEqual(["ping the team now"]);
  expect(await store.list()).toHaveLength(1);
});

test("a correction removed through useCorrections no longer decides the message in a composer on the page", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
  await localCorrections(who).save(PHRASE, "post_message");
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  const people = localCorrections(who);
  const list = renderHook(() => useCorrections(people));
  await flush();
  act(() => { result.current.setText(PHRASE); });
  expect(result.current.line?.source).toBe("user");
  const { remove } = list.result.current;
  await act(() => remove(PHRASE));
  act(() => { result.current.setText(""); });
  act(() => { result.current.setText(PHRASE); });
  expect(result.current.line?.source).not.toBe("user");
  await advance(120);
  expect(f.transport.decide).toHaveBeenCalledTimes(1);
});

test("a correction saved after a composer mounted decides the message there, and useCorrections lists it", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "Date"] });
  const f = fakeTransport();
  const { result } = renderComposer(f.transport);
  const people = localCorrections(who);
  const list = renderHook(() => useCorrections(people));
  await flush();
  await act(() => localCorrections(who).save(PHRASE, "post_message"));
  await flush();
  act(() => { result.current.setText(PHRASE); });
  expect(result.current.card?.action).toBe("post_message");
  expect(result.current.line?.source).toBe("user");
  expect(list.result.current.list.map(({ text }) => text)).toEqual([PHRASE]);
});

test("switching stores hides old corrections while loading and ignores a late removal result", async () => {
  const item = { text: TEXT, action: "send_email", savedAt: 1 };
  const dana = fakeStore([item]);
  const pending = deferred<Correction[]>();
  const sam = fakeStore();
  sam.list.mockReturnValueOnce(pending.promise);
  const { result, rerender } = renderHook((store) => useCorrections(store), { initialProps: dana });
  await flush();
  expect(result.current.list).toEqual([item]);
  const read = deferred<Correction[]>();
  dana.list.mockReturnValueOnce(read.promise);
  const removing = result.current.remove("unrelated");
  await flush();
  rerender(sam);
  expect(result.current.list).toEqual([]);
  const next = { ...item, text: "email someone else" };
  await settle(pending, [next]);
  expect(result.current.list).toEqual([next]);
  await settle(read, [item]);
  await removing;
  expect(result.current.list).toEqual([next]);
});

test("a late initial read cannot restore a removed correction", async () => {
  const pending = deferred<Correction[]>();
  const store = fakeStore();
  store.list.mockReturnValueOnce(pending.promise);
  const { result } = renderHook(() => useCorrections(store));
  await act(() => result.current.remove(TEXT));
  await settle(pending, [{ text: TEXT, action: "send_email", savedAt: 1 }]);
  expect(result.current.list).toEqual([]);
});

test("a removal cannot read or edit the previous person's store after switching or closing", async () => {
  const saved = deferred<undefined>();
  const previous = fakeStore();
  previous.remove.mockReturnValueOnce(saved.promise);
  const current = fakeStore();
  const { result, rerender, unmount } = renderHook((store) => useCorrections(store), { initialProps: previous });
  await flush();
  const remove = result.current.remove;
  const pending = remove(TEXT);
  rerender(current);
  await flush();
  saved.resolve(undefined);
  await pending;
  await remove(TEXT);
  expect(previous.list).toHaveBeenCalledOnce();
  expect(previous.remove).toHaveBeenCalledOnce();
  const afterClose = result.current.remove;
  unmount();
  await afterClose(TEXT);
  expect(current.list).toHaveBeenCalledOnce();
  expect(current.remove).not.toHaveBeenCalled();
});

test("corrections stay optional when the browser refuses access to storage", async () => {
  const blocked = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("blocked", "SecurityError");
  });
  try {
    const store = localCorrections({ org: "private", user: "a" });
    await store.save(TEXT, "send_email");
    expect(await store.list()).toEqual([]);
    await store.remove(TEXT);
  } finally {
    blocked.mockRestore();
  }
});
