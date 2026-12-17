import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { localCorrections, useCorrections } from "../../src/react";
import { advance, fakeTransport, flush, renderComposer } from "./fakes";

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
