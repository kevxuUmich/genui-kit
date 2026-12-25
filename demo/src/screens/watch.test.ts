import type { Decision } from "@kevinxu-cmd/genui-kit";
import { TransportError, type AllowanceTransport, type Transport } from "@kevinxu-cmd/genui-kit/react";
import { expect, test, vi } from "vitest";
import { demoTransport } from "../transport";
import { watched } from "./watch";

const signal = new AbortController().signal;
const decision: Decision = { action: "none", probabilities: { none: 1 }, source: "model", model: "m" };

function fake() {
  return {
    decide: vi.fn<Transport["decide"]>(() => Promise.resolve(decision)),
    fill: vi.fn<Transport["fill"]>(),
    context: vi.fn<Transport["context"]>(() => Promise.resolve({ context: null, account: null })),
    run: vi.fn<Transport["run"]>(() => Promise.resolve({ ok: true, result: null })),
    observe: vi.fn<Transport["observe"]>(() => Promise.resolve()),
    undo: vi.fn<AllowanceTransport["undo"]>(() => Promise.resolve({ ok: true })),
  };
}

test("the path is the one that answered the latest decision, and a listener hears each answer", async () => {
  const live = fake();
  vi.mocked(live.decide).mockRejectedValueOnce(new TransportError(429, "limit"));
  const screen = watched(demoTransport(live, fake()), { ran: () => undefined, undone: () => undefined });
  const heard = vi.fn();
  screen.subscribe(heard);
  await screen.decide("hi", { signal, messageId: "m1", timeZone: "UTC" });
  expect(screen.path()).toBe("local");
  await screen.decide("hi again", { signal, messageId: "m2", timeZone: "UTC" });
  expect(screen.path()).toBe("live");
  expect(heard.mock.calls.length).toBeGreaterThanOrEqual(2);
});

test("a run is told once it went through, and not when it failed", async () => {
  const live = fake();
  vi.mocked(live.run).mockResolvedValueOnce({ ok: false, error: "no" });
  const ran = vi.fn();
  const screen = watched(demoTransport(live, fake()), { ran, undone: () => undefined });
  const request = { action: "send_email", fields: { subject: "Hi" }, key: "k", text: "t" };
  await screen.run(request, { signal, messageId: "m1", timeZone: "UTC" });
  expect(ran).not.toHaveBeenCalled();
  await screen.run(request, { signal, messageId: "m1", timeZone: "UTC" });
  expect(ran).toHaveBeenCalledExactlyOnceWith({ action: "send_email", fields: { subject: "Hi" }, key: "k" });
});

test("an undo is told once it went through, and not when it failed", async () => {
  const local = fake();
  vi.mocked(local.undo).mockResolvedValueOnce({ ok: false, error: "no" });
  const undone = vi.fn();
  const screen = watched(demoTransport(fake(), local), { ran: () => undefined, undone });
  const request = { action: "create_event", key: "k" };
  await screen.undo(request, { signal, messageId: "m1", timeZone: "UTC" });
  expect(undone).not.toHaveBeenCalled();
  await screen.undo(request, { signal, messageId: "m1", timeZone: "UTC" });
  expect(undone).toHaveBeenCalledExactlyOnceWith("k");
});
