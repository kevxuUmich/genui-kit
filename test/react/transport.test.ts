import { expect, test, vi } from "vitest";
import type { AllowanceDraft, FillLine, Reason } from "../../src/core";
import { fetchTransport, TransportError } from "../../src/react";
import { samples, sampleView } from "../fixtures/view";

const options = { signal: new AbortController().signal, messageId: "m-1", timeZone: "Asia/Tokyo" };
const decision = { action: "send_email", probabilities: { send_email: 0.9, none: 0.1 }, source: "model", model: "jev-1" };
const lines: FillLine[] = [
  { step: "parse", fields: {}, ms: 1 },
  { step: "texts", fields: { subject: "Q3 deck" }, ms: 800 },
  { step: "end", complete: false, missing: ["to"], picks: [] },
];

function body(request: RequestInit | undefined): unknown {
  return JSON.parse(typeof request?.body === "string" ? request.body : "null");
}

test("it posts JSON with the op, and reads NDJSON lines as they arrive", async () => {
  const encoder = new TextEncoder();
  const stream = { controller: null as ReadableStreamDefaultController<Uint8Array> | null };
  const fetch = vi.fn<typeof globalThis.fetch>((_url, request) => {
    const sent = body(request) as { op: string };
    if (sent.op === "decide") return Promise.resolve(Response.json({ decision }));
    const ndjson = new ReadableStream<Uint8Array>({ start: (controller) => void (stream.controller = controller) });
    return Promise.resolve(new Response(ndjson, { headers: { "Content-Type": "application/x-ndjson" } }));
  });
  const transport = fetchTransport("/api/genui", { fetch, headers: { "X-Org": "o1" } });
  await expect(transport.decide("email dana", options)).resolves.toEqual(decision);
  const [url, request] = fetch.mock.calls[0] ?? [];
  expect([url, request?.method, request?.signal, body(request)]).toEqual(["/api/genui", "POST", options.signal, { op: "decide", text: "email dana", timeZone: "Asia/Tokyo" }]);
  expect(new Headers(request?.headers).get("Content-Type")).toBe("application/json");
  expect(new Headers(request?.headers).get("X-Org")).toBe("o1");
  const fill = transport.fill({ text: "email dana", action: "send_email" }, options)[Symbol.asyncIterator]();
  const first = fill.next();
  await vi.waitFor(() => { expect(stream.controller).not.toBeNull(); });
  stream.controller?.enqueue(encoder.encode(`${JSON.stringify(lines[0])}\n${JSON.stringify(lines[1]).slice(0, 9)}`));
  expect(await first).toEqual({ done: false, value: lines[0] });
  stream.controller?.enqueue(encoder.encode(`${JSON.stringify(lines[1]).slice(9)}\n${JSON.stringify(lines[2])}\n`));
  stream.controller?.close();
  expect([await fill.next(), await fill.next(), await fill.next()]).toEqual([
    { done: false, value: lines[1] },
    { done: false, value: lines[2] },
    { done: true, value: undefined },
  ]);
  expect(body(fetch.mock.calls[1]?.[1])).toEqual({ op: "fill", text: "email dana", action: "send_email", timeZone: "Asia/Tokyo" });
});

test("a route error is a TransportError with its status and code", async () => {
  const transport = fetchTransport("/api/genui", { fetch: () => Promise.resolve(Response.json({ error: "cap" }, { status: 429 })) });
  await expect(transport.decide("hi", options)).rejects.toMatchObject({ status: 429, code: "cap" });
  await expect(transport.decide("hi", options)).rejects.toBeInstanceOf(TransportError);
  const proxy = fetchTransport("/api/genui", { fetch: () => Promise.resolve(new Response("<html>Bad gateway</html>", { status: 502 })) });
  await expect(proxy.run({ action: "send_email", fields: {}, key: "k", text: "hi" }, options)).rejects.toMatchObject({ status: 502, code: "unknown" });
});

test("an answer that is not the protocol's shape is a TransportError rather than a crash in the card", async () => {
  const answer = (value: unknown) => fetchTransport("/api/genui", { fetch: () => Promise.resolve(Response.json(value)) });
  await expect(answer({ decision: { action: 1 } }).decide("hi", options)).rejects.toMatchObject({ status: 200, code: "bad_response" });
  await expect(answer({ context: null }).context({ action: "send_email", query: null }, options)).rejects.toMatchObject({ code: "bad_response" });
  await expect(answer("<html>").run({ action: "send_email", fields: {}, key: "k", text: "hi" }, options)).rejects.toMatchObject({ code: "bad_response" });
  const garbled = fetchTransport("/api/genui", { fetch: () => Promise.resolve(new Response(`${JSON.stringify(lines[1])}\n{"step":"texts"}\n`)) });
  const read: FillLine[] = [];
  const reading = (async () => {
    for await (const line of garbled.fill({ text: "hi", action: "send_email" }, options)) read.push(line);
  })();
  await expect(reading).rejects.toMatchObject({ code: "bad_response" });
  expect(read).toEqual([lines[1]]);
});

test("context, run and observe post their ops, a failed run is an answer, and an abort stays an abort", async () => {
  const answers: Record<string, Response> = {
    context: Response.json({ context: { busy: [] }, account: { id: "a-1", label: "you@company.example" } }),
    run: Response.json({ ok: false, error: "The action did not run." }),
    observe: new Response(null, { status: 204 }),
  };
  const fetch = vi.fn<typeof globalThis.fetch>((_url, request) => {
    request?.signal?.throwIfAborted();
    const answer = answers[(body(request) as { op: string }).op];
    return answer ? Promise.resolve(answer) : Promise.reject(new Error("no answer"));
  });
  const transport = fetchTransport("/api/genui", { fetch });
  await expect(transport.context({ action: "send_email", query: { day: "2026-12-18" } }, options)).resolves.toEqual({
    context: { busy: [] },
    account: { id: "a-1", label: "you@company.example" },
  });
  await expect(transport.run({ action: "send_email", fields: { subject: "Hi" }, key: "k-1", text: "hi" }, options)).resolves.toEqual({
    ok: false,
    error: "The action did not run.",
  });
  const event = { messageId: "m-1", action: "send_email", probabilities: { send_email: 1 }, source: "pin" as const, model: null, outcome: "sent" as const };
  await expect(transport.observe(event, options)).resolves.toBeUndefined();
  expect(fetch.mock.calls.map(([, request]) => body(request))).toEqual([
    { op: "context", action: "send_email", query: { day: "2026-12-18" }, timeZone: "Asia/Tokyo" },
    { op: "run", action: "send_email", fields: { subject: "Hi" }, key: "k-1", text: "hi", timeZone: "Asia/Tokyo" },
    { op: "observe", event, timeZone: "Asia/Tokyo" },
  ]);
  const stopped = new AbortController();
  stopped.abort();
  await expect(transport.decide("hi", { signal: stopped.signal, messageId: "m-2", timeZone: "Asia/Tokyo" })).rejects.toMatchObject({ name: "AbortError" });
});

test("it streams a view line by line, and refuses a part nothing can draw", async () => {
  const viewLines = [{ title: "T" }, { part: samples.bars }, { lead: "Measles leads." }, { end: "done" }];
  const answers = [viewLines, [{ title: "T" }, { part: { kind: "map" } }]];
  const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response((answers.shift() ?? []).map((line) => `${JSON.stringify(line)}\n`).join(""))));
  const transport = fetchTransport("/api/genui", { fetch });
  const read = async () => {
    const found = [];
    for await (const line of transport.generate({ text: "make it a timeline", previous: sampleView }, options)) found.push(line);
    return found;
  };
  expect(await read()).toEqual(viewLines);
  expect(body(fetch.mock.calls[0]?.[1])).toEqual({ op: "generate", text: "make it a timeline", previous: sampleView, timeZone: "Asia/Tokyo" });
  await expect(read()).rejects.toMatchObject({ code: "bad_response" });
});

const draft: AllowanceDraft = { action: "send_email", to: [{ id: "dana", label: "Dana Lee" }], item: null, money: { currency: "USD", each: 20, total: 60 }, times: 10, days: 30 };
const allowance = { ...draft, id: "al-1", grantedAt: "2026-12-24T10:00:00.000Z" };

test("the limits and undo post their ops and read back what the route answers", async () => {
  const list = [{ allowance: { ...allowance, item: { id: "socks", label: "Crew socks" }, money: null }, used: { times: 2, amount: 33.98 } }];
  const answers = [{ allowances: list }, { allowance }, { ok: true }, { ok: true }, { ok: false, error: "The calendar is offline." }];
  const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(Response.json(answers.shift())));
  const transport = fetchTransport("/api/genui", { fetch });
  await expect(transport.allowances(options)).resolves.toEqual(list);
  await expect(transport.grant(draft, options)).resolves.toEqual(allowance);
  await expect(transport.revoke("al-1", options)).resolves.toBeUndefined();
  await expect(transport.undo({ action: "send_email", key: "k-1" }, options)).resolves.toEqual({ ok: true });
  await expect(transport.undo({ action: "send_email", key: "k-1" }, options)).resolves.toEqual({ ok: false, error: "The calendar is offline." });
  const undo = { op: "undo", action: "send_email", key: "k-1", timeZone: "Asia/Tokyo" };
  expect(fetch.mock.calls.map(([, request]) => body(request))).toEqual([
    { op: "allowances", timeZone: "Asia/Tokyo" },
    { op: "grant", allowance: draft, timeZone: "Asia/Tokyo" },
    { op: "revoke", id: "al-1", timeZone: "Asia/Tokyo" },
    undo,
    undo,
  ]);
});

test("a limit, a revoke or an undo in the wrong shape is a bad response", async () => {
  const answer = (value: unknown) => fetchTransport("/api/genui", { fetch: () => Promise.resolve(Response.json(value)) });
  const bad = { status: 200, code: "bad_response" };
  await expect(answer({ allowances: [{ allowance }] }).allowances(options)).rejects.toMatchObject(bad);
  await expect(answer({ allowance: { ...allowance, times: "ten" } }).grant(draft, options)).rejects.toMatchObject(bad);
  await expect(answer({ ok: false, error: "No." }).revoke("al-1", options)).rejects.toMatchObject(bad);
  await expect(answer({ ok: false }).undo({ action: "send_email", key: "k-1" }, options)).rejects.toMatchObject(bad);
});

test("a run's answer keeps every kind of reason, and refuses one it does not know", async () => {
  const reasons: Reason[] = [
    { kind: "undescribed" },
    { kind: "incomplete", fields: ["to"] },
    { kind: "always_asks" },
    { kind: "money", money: { amount: 16.99, currency: "USD" } },
    { kind: "social", reaches: [{ id: "dana", label: "Dana Lee" }] },
    { kind: "irreversible" },
    { kind: "over_limit", by: "total", allowance },
  ];
  const run = (value: unknown) => fetchTransport("/api/genui", { fetch: () => Promise.resolve(Response.json(value)) })
    .run({ action: "send_email", fields: {}, key: "k-1", text: "hi", auto: true }, options);
  const refusal = { ok: false, mayHaveRun: false, error: "Ask first.", reasons };
  await expect(run(refusal)).resolves.toEqual(refusal);
  await expect(run({ ...refusal, reasons: [{ kind: "mood" }] })).rejects.toMatchObject({ code: "bad_response" });
});
