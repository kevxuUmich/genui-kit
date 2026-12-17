import { expect, test, vi } from "vitest";
import type { Candidate, JsonValue } from "../../src/core";
import { createHandler, type Ctx, type WriterInput } from "../../src/server";
import { config } from "../fixtures/config";
import { bindings, fill, lines, post, stubLookups } from "./request";

const dana: Candidate = { id: "c-lee", label: "Dana Lee", detail: "dana.lee@company.example", value: "dana.lee@company.example" };

function clocked() {
  const clock = { at: Date.parse("2026-12-15T12:00:00Z") };
  const context = { create_event: vi.fn<(query: JsonValue, ctx: Ctx) => Promise<JsonValue>>(async () => ({ busy: [] })) };
  const contact = vi.fn<(query: string, ctx: Ctx) => Promise<Candidate[]>>(async () => [dana]);
  const write = {
    entities: vi.fn<(input: WriterInput, ctx: Ctx) => Promise<Record<string, string[]> | null>>(async () => ({ to: ["dana"] })),
    texts: vi.fn<(input: WriterInput, ctx: Ctx) => Promise<Record<string, string> | null>>(async () => ({ subject: "Hi", body: "Hi." })),
  };
  const handler = createHandler(config, bindings({ context, write, lookup: { ...stubLookups, contact }, now: () => new Date(clock.at) }));
  return { clock, context, contact, write, handler };
}

test("context and lookup answers are kept for 30 seconds, then asked again", async () => {
  const { clock, context, contact, handler } = clocked();
  const both = async () => {
    await handler(post({ op: "context", action: "create_event", query: { week: "2026-12-14" }, timeZone: "America/New_York" }));
    await lines(await handler(fill("email dana", "send_email")));
  };
  await both();
  clock.at += 29_000;
  await both();
  expect([context.create_event.mock.calls.length, contact.mock.calls.length]).toEqual([1, 1]);
  clock.at += 2_000;
  await both();
  expect([context.create_event.mock.calls.length, contact.mock.calls.length]).toEqual([2, 2]);
});

test("what the writer wrote for a text is kept for 10 minutes, then written again", async () => {
  const { clock, write, handler } = clocked();
  await lines(await handler(fill("email dana", "send_email")));
  clock.at += 9 * 60_000;
  await lines(await handler(fill("email dana", "send_email")));
  expect([write.entities.mock.calls.length, write.texts.mock.calls.length]).toEqual([1, 1]);
  clock.at += 2 * 60_000;
  await lines(await handler(fill("email dana", "send_email")));
  expect([write.entities.mock.calls.length, write.texts.mock.calls.length]).toEqual([2, 2]);
});
