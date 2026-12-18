import { beforeEach, expect, test, vi } from "vitest";
import { readNdjson, type Candidate, type GenuiConfig, type JsonObject, type ParseContext } from "../../src/core";
import { createHandler, WriterAuthError, type Ctx, type WriterInput } from "../../src/server";
import { config } from "../fixtures/config";
import { gate } from "../schedule";
import { bindings, fill, lines, stubLookups } from "./request";

const fixedNow = new Date("2026-12-15T10:00:00Z");
const cand = (id: string, label: string, detail: string): Candidate => ({ id, label, detail, value: detail });
const danaLee = cand("c-lee", "Dana Lee", "dana.lee@company.example");
const danaOrtiz = cand("c-ortiz", "Dana Ortiz", "dana.ortiz@company.example");
const q3Deck = cand("f-q3", "Q3 deck.pdf", "Finance / Quarterly reviews");
const text = "email dana the q3 deck";
const otherText = "email dana the q3 deck today";
const NAMES: Record<string, Record<string, string[]>> = {
  [text]: { to: ["dana"], attachment: ["q3 deck"] },
  [otherText]: { to: ["dana"], attachment: ["q3 deck"] },
  "email dana and zed the q3 deck": { to: ["dana", "zed"], attachment: ["q3 deck"] },
};
const PEOPLE: Record<string, Candidate[]> = { dana: [danaLee, danaOrtiz] };
const FILES: Record<string, Candidate[]> = { "q3 deck": [q3Deck] };

const parse = vi.fn<(text: string, ctx: ParseContext) => JsonObject>(() => ({
  start: { dateTime: "2026-12-18T12:00", timeZone: "America/New_York" },
  end: { dateTime: "2026-12-18T13:00", timeZone: "America/New_York" },
}));
const cfg: GenuiConfig = { ...config, actions: { ...config.actions, create_event: { ...config.actions.create_event, parse } } };
const lookups = {
  ...stubLookups,
  contact: vi.fn<(query: string, ctx: Ctx) => Promise<Candidate[]>>(async (query) => PEOPLE[query] ?? []),
  file: vi.fn<(query: string, ctx: Ctx) => Promise<Candidate[]>>(async (query) => FILES[query] ?? []),
};
const writer = {
  entities: vi.fn<(input: WriterInput, ctx: Ctx) => Promise<Record<string, string[]> | null>>(async (input) => {
    return NAMES[input.text] ?? {};
  }),
  texts: vi.fn<(input: WriterInput, ctx: Ctx) => Promise<Record<string, string> | null>>(async () => ({
    subject: "Q3 deck",
    body: "Hi Dana, here it is.",
  })),
};

let handler: (request: Request) => Promise<Response>;
let bare: (request: Request) => Promise<Response>;
beforeEach(() => {
  vi.clearAllMocks();
  handler = createHandler(cfg, bindings({ write: writer, lookup: lookups, now: () => fixedNow }));
  bare = createHandler(cfg, bindings({ lookup: lookups, now: () => fixedNow }));
});

test("parse comes first, end last, and the rest as each step finishes", async () => {
  const delayed = gate<Record<string, string[]>>();
  writer.entities.mockImplementationOnce(delayed.wait);
  const res = await handler(fill(text, "send_email"));
  expect(res.headers.get("content-type")).toBe("application/x-ndjson");
  if (!res.body) throw new Error("Expected a streaming response");
  const stream = readNdjson(res.body);
  await delayed.started;
  expect(await stream.next()).toMatchObject({ value: { step: "parse" } });
  expect(await stream.next()).toMatchObject({ value: { step: "texts" } });
  delayed.resolve({ to: ["dana"], attachment: ["q3 deck"] });
  const rest = [];
  for await (const line of stream) rest.push(line.step);
  expect(rest).toEqual(["entities", "lookup", "lookup", "end"]);
});

test("one candidate fills, several are ranked chips, none is a miss", async () => {
  const out = await lines(await handler(fill("email dana and zed the q3 deck", "send_email")));
  expect(out).toContainEqual(expect.objectContaining({ field: "attachment", query: "q3 deck", value: q3Deck }));
  expect(out).toContainEqual(expect.objectContaining({ field: "to", query: "dana", candidates: [danaLee, danaOrtiz] }));
  expect(out).toContainEqual(expect.objectContaining({ field: "to", query: "zed", miss: true }));
  expect(out.at(-1)).toEqual({ step: "end", complete: false, missing: [], picks: ["to"] });
});

test("each step is memoised for one person only", async () => {
  for (const user of ["u1", "u1", "u2"]) await lines(await handler(fill(text, "send_email", { user })));
  expect(lookups.contact).toHaveBeenCalledTimes(2);
  expect(writer.entities).toHaveBeenCalledTimes(2);
});

test("an aborted request aborts its lookups and writes no end", async () => {
  const controller = new AbortController();
  let seen: AbortSignal | undefined;
  const contact = (_query: string, ctx: Ctx) => {
    seen = ctx.signal;
    controller.abort();
    return Promise.reject(new DOMException("The operation was aborted.", "AbortError"));
  };
  const handle = createHandler(cfg, bindings({ write: writer, lookup: { ...lookups, contact }, now: () => fixedNow }));
  const out = await lines(await handle(fill(text, "send_email", { signal: controller.signal })));
  expect(seen?.aborted).toBe(true);
  expect(out.map((l) => l.step)).not.toContain("end");
});

test("a refusal leaves its fields empty, and an auth error turns the writer off once", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  writer.texts.mockResolvedValueOnce({});
  expect((await lines(await handler(fill(text, "send_email")))).at(-1)).toMatchObject({ missing: ["subject", "body"] });
  writer.texts.mockRejectedValueOnce(new WriterAuthError("refused"));
  await lines(await handler(fill(otherText, "send_email")));
  await lines(await handler(fill("email dana and zed the q3 deck", "send_email")));
  expect(writer.texts).toHaveBeenCalledTimes(2);
  expect(console.error).toHaveBeenCalledTimes(1);
  error.mockRestore();
});

test("without a writer the fill is parse alone, and end names what the person fills", async () => {
  expect((await lines(await bare(fill("lunch with sam friday at noon", "create_event")))).at(-1)).toEqual({
    step: "end",
    complete: false,
    missing: ["title"],
    picks: [],
  });
});

test("parse gets the bindings' clock, the request's time zone and its locale", async () => {
  await lines(await handler(fill("x y z", "create_event", { timeZone: "Asia/Tokyo", headers: { "Accept-Language": "fr-FR,fr;q=0.9" } })));
  expect(parse).toHaveBeenCalledWith("x y z", { now: fixedNow, timeZone: "Asia/Tokyo", locale: "fr-FR" });
});
