import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { Allowance, AllowanceDraft, AllowanceStatus } from "../../src/core";
import { TransportError, useAllowances } from "../../src/react";
import { fail, fakeAllowances, flush, settle } from "./fakes";

const draft: AllowanceDraft = { action: "reorder", to: [], item: { id: "socks", label: "Crew socks" }, money: { currency: "USD", each: 20, total: 60 }, times: 10, days: 30 };
const socks: Allowance = { ...draft, id: "al-1", grantedAt: "2026-12-24T10:00:00.000Z" };
const status = (id: string): AllowanceStatus => ({ allowance: { ...socks, id }, used: { times: 2, amount: 33.98 } });
const setup = (f = fakeAllowances()) => {
  const onError = vi.fn();
  return { f, onError, ...renderHook(({ transport }) => useAllowances({ transport, onError }), { initialProps: { transport: f.transport } }) };
};

test("it lists the person's limits, and a grant and a revoke each load the list again", async () => {
  const { f, result } = setup();
  expect(result.current).toMatchObject({ list: [], ready: false });
  await settle(f.list(0), []);
  expect(result.current).toMatchObject({ list: [], ready: true });
  const granting = result.current.grant(draft);
  await settle(f.grant(0), socks);
  await settle(f.list(1), [status("al-1")]);
  expect(await granting).toEqual(socks);
  expect(f.transport.grant.mock.calls[0]?.[0]).toEqual(draft);
  expect(result.current.list).toEqual([status("al-1")]);
  const revoking = result.current.revoke("al-1");
  await settle(f.revoke(0), undefined);
  await settle(f.list(2), []);
  expect(await revoking).toBe(true);
  expect(f.transport.revoke.mock.calls[0]?.[0]).toBe("al-1");
  expect(result.current.list).toEqual([]);
});

test("a failed grant is null and a failed revoke is false, each after onError, and the list is read again", async () => {
  const { f, result, onError } = setup();
  await settle(f.list(0), [status("al-1")]);
  const lost = new TypeError("Load failed");
  const granting = result.current.grant(draft);
  await fail(f.grant(0), lost);
  expect(onError.mock.calls).toEqual([["grant", lost]]);
  await settle(f.list(1), [status("al-1"), status("al-2")]);
  expect(await granting).toBeNull();
  expect(result.current.list).toHaveLength(2);
  const down = new TransportError(502, "server");
  const revoking = result.current.revoke("al-1");
  await fail(f.revoke(0), down);
  await settle(f.list(2), [status("al-1")]);
  expect(await revoking).toBe(false);
  expect(onError.mock.calls).toEqual([["grant", lost], ["revoke", down]]);
});

test("a list that cannot be read is empty and not ready, until reload reads it", async () => {
  const { f, result, onError } = setup();
  await settle(f.list(0), [status("al-1")]);
  act(() => { result.current.reload(); });
  const down = new TransportError(502, "server");
  await fail(f.list(1), down);
  expect(result.current).toMatchObject({ list: [], ready: false });
  expect(onError.mock.calls).toEqual([["allowances", down]]);
  act(() => { result.current.reload(); });
  await settle(f.list(2), [status("al-1")]);
  expect(result.current).toMatchObject({ list: [status("al-1")], ready: true });
});

test("an older read cannot replace a newer one", async () => {
  const { f, result, onError } = setup();
  act(() => { result.current.reload(); });
  await settle(f.list(1), [status("new")]);
  await settle(f.list(0), [status("old")]);
  expect(result.current.list).toEqual([status("new")]);
  act(() => { result.current.reload(); });
  act(() => { result.current.reload(); });
  await settle(f.list(3), []);
  await fail(f.list(2), new TypeError("Load failed"));
  expect(result.current).toMatchObject({ list: [], ready: true });
  expect(onError).not.toHaveBeenCalled();
});

test("another person's transport hides the last list at once and ignores every late answer to it", async () => {
  const { f, result, rerender, onError } = setup();
  await settle(f.list(0), [status("al-1")]);
  const late = [result.current.grant(draft), result.current.revoke("al-1")];
  const old = result.current;
  const next = fakeAllowances();
  rerender({ transport: next.transport });
  expect(result.current).toMatchObject({ list: [], ready: false });
  await settle(next.list(0), [status("theirs")]);
  await settle(f.grant(0), socks);
  await fail(f.revoke(0), new TypeError("Load failed"));
  expect(await Promise.all(late)).toEqual([null, false]);
  expect(await old.grant(draft)).toBeNull();
  expect(await old.revoke("al-1")).toBe(false);
  expect(result.current.list).toEqual([status("theirs")]);
  expect([f.transport.allowances, f.transport.grant, next.transport.allowances, next.transport.grant].map((spy) => spy.mock.calls.length)).toEqual([1, 1, 1, 0]);
  expect(onError).not.toHaveBeenCalled();
});

test("nothing is read, sent or reported once it unmounts", async () => {
  const { f, result, unmount, onError } = setup();
  const { grant, revoke, reload } = result.current;
  unmount();
  expect(f.transport.allowances.mock.calls[0]?.[0].signal.aborted).toBe(true);
  await fail(f.list(0), new DOMException("The operation was aborted.", "AbortError"));
  reload();
  expect([await grant(draft), await revoke("al-1")]).toEqual([null, false]);
  await flush();
  expect([f.transport.allowances, f.transport.grant, f.transport.revoke].map((spy) => spy.mock.calls.length)).toEqual([1, 0, 0]);
  expect(onError).not.toHaveBeenCalled();
});
