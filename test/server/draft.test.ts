import { expect, test, vi } from "vitest";
import type { GenuiConfig } from "../../src/core";
import { createHandler, type WriterInput } from "../../src/server";
import { config } from "../fixtures/config";
import { bindings, fill, lines } from "./request";

const early = { start: "09:00", end: "10:00" };
const late = { start: "14:00", end: "15:00" };
const request = (timeZone = "UTC") => fill("schedule a meeting", "create_event", { timeZone });
const now = () => new Date("2026-12-15T08:00:00Z");
const calendar: GenuiConfig = {
  ...config,
  actions: {
    create_event: {
      ...config.actions.create_event,
      draft: () => ({
        fields: { ...early, title: "Meeting", guests: ["unverified"], other: "ignore" },
        choice: { field: "start", options: { early, late, invalid: { ...late, guests: ["unverified"] } } },
      }),
    },
  },
};

test("an editable draft arrives first and one writer call can refine the title and choose a complete slot", async () => {
  const texts = vi.fn(async (input: WriterInput) => ({ title: "Team sync", start: input.choice?.options.at(-1) ?? "", end: "19:00", guests: "Pat" }));
  const route = createHandler(calendar, bindings({ now, write: { entities: async () => ({}), texts } }));
  const out = await lines(await route(request()));
  expect(out[0]).toMatchObject({ step: "parse" });
  expect(out[0]?.step === "parse" && out[0].fields).toEqual({ title: "Meeting", ...early });
  expect(texts.mock.calls[0]?.[0].choice).toEqual({ field: "start", options: ["early", "late"], now: "2026-12-15T08:00Z", timeZone: "UTC" });
  expect(out.find((line) => line.step === "texts")?.fields).toEqual({ title: "Team sync", ...late });
  expect(out.at(-1)).toMatchObject({ complete: true });
  await lines(await route(request()));
  expect(texts).toHaveBeenCalledTimes(1);
  await lines(await route(request("America/New_York")));
  expect(texts).toHaveBeenCalledTimes(2);
});

test("unoffered model output and blank text leave a useful draft intact", async () => {
  const route = createHandler(calendar, bindings({ now, write: { entities: async () => null, texts: async () => ({ title: " ", start: "yesterday" }) } }));
  const out = await lines(await route(request()));
  expect(out.find((line) => line.step === "texts")?.fields).toEqual({});
  expect(out.at(-1)).toMatchObject({ complete: true });
});
