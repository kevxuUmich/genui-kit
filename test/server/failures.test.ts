import { expect, test, vi } from "vitest";
import type { GenuiConfig } from "../../src/core";
import { createHandler, type Ctx, type WriterInput } from "../../src/server";
import { config } from "../fixtures/config";
import { bindings, fill, lines, post, stubLookups } from "./request";

test("a failing classifier, parse, lookup or writer is logged once for each kind of failure", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const parse = () => {
    throw new RangeError("bad date");
  };
  const cfg: GenuiConfig = { ...config, actions: { ...config.actions, create_event: { ...config.actions.create_event, parse } } };
  const handler = createHandler(
    cfg,
    bindings({
      classify: { maxOptions: 9, classify: () => Promise.reject(new TypeError("network down")) },
      write: { entities: async () => ({ to: ["dana"] }), texts: () => Promise.reject(new Error("texts down")) },
      lookup: { ...stubLookups, contact: () => Promise.reject(new Error("contacts down")) },
    }),
  );
  for (const round of [1, 2]) {
    await handler(post({ op: "decide", text: `email dana ${String(round)}`, timeZone: "America/New_York" }));
    await lines(await handler(fill(`email dana ${String(round)}`, "send_email")));
    await lines(await handler(fill(`lunch friday ${String(round)}`, "create_event")));
  }
  expect(error.mock.calls.map(([line]) => String(line)).sort()).toEqual([
    "genui-kit: the classifier failed with TypeError: network down",
    "genui-kit: the lookup binding for contact failed with Error: contacts down",
    "genui-kit: the parse function for create_event failed with RangeError: bad date",
    "genui-kit: the writer failed with Error: texts down",
  ]);
  error.mockRestore();
});

test("cancelling a fill's stream aborts its work even when the request's own signal never fires", async () => {
  const seen: AbortSignal[] = [];
  const hang = (_input: WriterInput, ctx: Ctx) => {
    seen.push(ctx.signal);
    return new Promise<null>(() => undefined);
  };
  const handler = createHandler(config, bindings({ write: { entities: hang, texts: hang } }));
  const response = await handler(fill("email dana", "send_email"));
  expect(seen.map((signal) => signal.aborted)).toEqual([false, false]);
  await response.body?.cancel();
  expect(seen.map((signal) => signal.aborted)).toEqual([true, true]);
});
