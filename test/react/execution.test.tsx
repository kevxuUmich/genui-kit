import { act, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { JsonObject } from "../../src/core";
import { fetchTransport } from "../../src/react";
import { createHandler, type Bindings } from "../../src/server";
import { config } from "../fixtures/config";
import { bindings, ORIGIN } from "../server/request";
import { deferred } from "../schedule";
import { dana, described, key, renderComposer } from "./fakes";

const sam = { ...dana, id: "sam", label: "Sam", value: "sam@example.com" };
const deck = { ...dana, id: "deck", label: "Q3 deck", value: "deck" };
const original = "send an email to dana";
const revised = "send an email to sam";

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

type Scenario = { loseResponse?: boolean; throwAfterSend?: boolean; reconcile?: NonNullable<Bindings["reconcile"]> };

function setup(options: Scenario = {}) {
  const sent: JsonObject[] = [];
  const contacts = deferred<typeof sam[]>();
  const make = () => createHandler(config, bindings({
    reconcile: options.reconcile ?? {},
    origins: (origin) => origin === null,
    write: {
      texts: async ({ text }) => ({ subject: "Q3", body: text === revised ? "Hello Sam" : "Hello Dana" }),
      entities: async ({ text }) => ({ to: [text === revised ? "sam" : "dana"], attachment: ["deck"] }),
    },
    lookup: { contact: async (name) => name === "sam" ? contacts.promise : [dana], file: async () => [deck], channel: async () => [] },
    run: {
      send_email: async (fields) => {
        sent.push(fields);
        if (options.throwAfterSend) throw new Error("Acknowledgment lost");
        return "sent";
      },
    },
  }));
  let handler = make();
  let lost = false;
  const transport = fetchTransport(ORIGIN, {
    fetch: async (input, init) => {
      const response = await handler(new Request(input, init));
      if (options.loseResponse && sent.length && !lost) {
        lost = true;
        throw new TypeError("Connection closed");
      }
      return response;
    },
  });
  const { result } = renderComposer(transport);
  const enter = () => { act(() => { result.current.onKeyDown(key("Enter")); }); };
  const type = (text: string) => { act(() => { result.current.setText(text); }); };
  const edit = (patch: JsonObject) => { act(() => { result.current.card?.props.set(patch); }); };
  return { result, sent, contacts, enter, type, edit, restart: () => { handler = make(); } };
}

async function ready(options?: Parameters<typeof setup>[0]) {
  const app = setup(options);
  app.type(original);
  app.enter();
  await waitFor(() => { expect(app.result.current.card).toMatchObject({ canConfirm: true, filling: false }); });
  return app;
}

test("Enter cannot send a new body to the old recipient before the replacement lookup lands", async () => {
  const { type, enter, result, contacts, sent, edit } = await ready();
  edit({ subject: "My subject" });
  type(revised);
  expect(result.current.card?.canConfirm).toBe(false);
  await waitFor(() => { expect(result.current.card?.props.fields["body"]).toBe("Hello Sam"); });
  enter();
  expect(result.current.card?.stage).toBe("open");
  contacts.resolve([sam]);
  await waitFor(() => { expect(result.current.card?.canConfirm).toBe(true); });
  enter();
  await waitFor(() => { expect(result.current.card?.stage).toBe("done"); });
  expect(sent).toEqual([{ subject: "My subject", body: "Hello Sam", to: [sam], attachment: deck }]);
});

test("removing an optional attachment produces an executable card", async () => {
  const { result, edit, sent, enter } = await ready();
  expect(result.current.card?.props.fields["attachment"]).toEqual(deck);
  edit({ attachment: null });
  expect(result.current.card?.canConfirm).toBe(true);
  enter();
  await waitFor(() => { expect(result.current.card?.stage).toBe("done"); });
  expect(sent).toEqual([{ subject: "Q3", body: "Hello Dana", to: [dana], attachment: null }]);
});

test("a binding losing its acknowledgment reports uncertainty across retries and runs once", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { result, sent, enter } = await ready({ throwAfterSend: true });
  for (let i = 0; i < 2; i += 1) {
    enter();
    await waitFor(() => { expect(result.current.card?.errorCode).toBe("may_have_run"); });
  }
  expect(sent).toHaveLength(1);
});

test("a lost response freezes the submitted fields and retry recovers the original receipt", async () => {
  const { result, edit, sent, enter } = await ready({ loseResponse: true });
  enter();
  await waitFor(() => { expect(result.current.card?.errorCode).toBe("may_have_run"); });
  edit({ subject: "A different email" });
  expect(result.current.card?.props.fields).toEqual(sent[0]);
  enter();
  await waitFor(() => { expect(result.current.card?.stage).toBe("done"); });
  expect(sent).toHaveLength(1);
});

test("a retained confirmation cannot repeat a delivery after a lost receipt and handler restart", async () => {
  const { result, sent, restart } = await ready({ loseResponse: true });
  const initial = result.current;
  act(() => { initial.confirm(); });
  await waitFor(() => { expect(result.current.card?.errorCode).toBe("may_have_run"); });
  restart();
  act(() => { initial.confirm(); });
  await waitFor(() => { expect(result.current.card?.stage).not.toBe("running"); });
  expect(sent).toHaveLength(1);
  expect(result.current.card?.errorCode).toBe("may_have_run");
});

test("after a restart the composer checks an uncertain receipt without resubmitting the email", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const lookup = vi.fn<NonNullable<Bindings["reconcile"]>[string]>()
    .mockResolvedValueOnce({ status: "unknown" })
    .mockResolvedValueOnce({ status: "succeeded", result: "original receipt" });
  const { result, sent, enter, restart } = await ready({ throwAfterSend: true, reconcile: { send_email: lookup } });
  enter();
  await waitFor(() => { expect(result.current.card?.errorCode).toBe("may_have_run"); });
  restart();
  enter();
  await waitFor(() => { expect(lookup).toHaveBeenCalledOnce(); });
  await waitFor(() => { expect(result.current.card?.stage).toBe("failed"); });
  enter();
  await waitFor(() => { expect(result.current.card).toMatchObject({ stage: "done", result: "original receipt" }); });
  expect(sent).toHaveLength(1);
  expect(lookup.mock.calls[0]?.[1].key).toEqual(lookup.mock.calls[1]?.[1].key);
});

test("a private hold runs on Enter through the real route, can be undone, and stops when the server knows better", async () => {
  const run = vi.fn<Bindings["run"][string]>(async () => "event-1");
  const undo = vi.fn<NonNullable<Bindings["undo"]>[string]>(async () => undefined);
  const effects = vi.fn<NonNullable<Bindings["effects"]>[string]>().mockResolvedValueOnce({}).mockResolvedValue({ reaches: [{ id: "dana", label: "Dana Lee" }] });
  const times = () => ({ start: "2026-12-25T14:00", end: "2026-12-25T15:00" });
  const event = { ...config.actions.create_event, ...described.actions["create_event"], parse: times };
  const timed = { ...described, actions: { ...described.actions, create_event: event } };
  const handler = createHandler(timed, bindings({
    origins: (origin) => origin === null,
    write: { texts: async () => ({ title: "Focus time" }), entities: async () => ({}) },
    run: { create_event: run },
    undo: { create_event: undo },
    effects: { create_event: effects },
  }));
  const { result } = renderComposer(fetchTransport(ORIGIN, { fetch: async (input, init) => handler(new Request(input, init)) }), { config: timed });
  const hold = () => {
    act(() => { result.current.setText("focus time friday"); });
    act(() => { result.current.force("create_event"); });
    act(() => { result.current.onKeyDown(key("Enter")); });
  };
  hold();
  await waitFor(() => { expect(result.current.card).toMatchObject({ stage: "done", undo: "ready" }); });
  act(() => { result.current.undo(); });
  await waitFor(() => { expect(result.current.card?.undo).toBe("undone"); });
  expect(undo.mock.calls[0]?.[0]).toBe(run.mock.calls[0]?.[1].key);
  hold();
  await waitFor(() => { expect(result.current.card).toMatchObject({ stage: "open", canConfirm: true, reasons: [{ kind: "social" }] }); });
  expect(run).toHaveBeenCalledOnce();
  act(() => { result.current.onKeyDown(key("Enter")); });
  await waitFor(() => { expect(result.current.card?.stage).toBe("done"); });
  expect(run).toHaveBeenCalledTimes(2);
});
