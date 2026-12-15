import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { localCorrections, useCorrections } from "../../src/react";
import { flush } from "./fakes";

afterEach(() => {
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
