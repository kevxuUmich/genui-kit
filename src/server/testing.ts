import * as z from "zod/mini";
import { canonicalJson, type GenuiConfig } from "../core";
import type { Bindings } from "./bindings";
import { createHandler } from "./handler";
import { timeZone } from "./schemas";

type Handler = (request: Request) => Promise<Response>;

export type IdempotencyProbe = {
  config: GenuiConfig;
  makeBindings: () => Bindings;
  request: Request;
  countEffects: () => number | Promise<number>;
  countRecords?: () => number | Promise<number>;
};

const run = z.strictObject({
  op: z.literal("run"),
  action: z.string(),
  fields: z.record(z.string(), z.json()),
  text: z.string(),
  timeZone,
  key: z.string().check(z.minLength(8), z.maxLength(64)),
});

const receipt = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), result: z.json() }),
  z.object({ ok: z.literal(false), error: z.string(), mayHaveRun: z.literal(true) }),
]);

async function submit(handler: Handler, request: Request) {
  const response = await handler(request.clone());
  if (!response.ok) throw new Error(`The run returned HTTP ${String(response.status)}. Check the sandbox request and binding.`);
  const parsed = receipt.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error("Expected a successful run or an explicitly uncertain outcome. Check the sandbox binding.");
  return parsed.data;
}

async function checkCount(probe: IdempotencyProbe, stage: string) {
  const count = await probe.countEffects();
  if (count !== 1) throw new Error(`Counted ${String(count)} effects after ${stage}. Expected exactly one. Check the destination by key.`);
}

export async function assertIdempotentRun(probe: IdempotencyProbe): Promise<void> {
  const { request } = probe;
  const parsed = run.safeParse(await request.clone().json().catch(() => null));
  if (request.method !== "POST" || !parsed.success) {
    throw new Error("Supply a POST run request with a fresh key for a sandbox destination.");
  }
  if (await probe.countEffects() !== 0) throw new Error("Use a fresh key with no previous effects in the sandbox.");
  if (probe.countRecords && await probe.countRecords() !== 0) throw new Error("Use a fresh key with no conversation records.");
  const bindings = probe.makeBindings();
  const makeHandler = () => createHandler(probe.config, probe.makeBindings());
  const first = createHandler(probe.config, bindings);
  const second = makeHandler();
  const results = await Promise.allSettled([submit(first, request), submit(second, request)]);
  const pair = results.map((result) => {
    if (result.status === "fulfilled") return result.value;
    throw result.reason instanceof Error ? result.reason : new Error("A sandbox handler rejected the run.");
  });
  await checkCount(probe, "concurrent submissions");
  const replay = await submit(makeHandler(), request);
  await checkCount(probe, "replay");
  if (!replay.ok) throw new Error("A fresh handler must recover the result of the original run.");
  const expected = canonicalJson(replay.result);
  if (pair.some((answer) => answer.ok && canonicalJson(answer.result) !== expected)) {
    throw new Error("Return the same result for each successful submission of the same key.");
  }
  if (bindings.reconcile && Object.hasOwn(bindings.reconcile, parsed.data.action)) {
    const headers = new Headers(request.headers);
    headers.delete("Content-Length");
    const check = new Request(request, { headers, body: JSON.stringify({ ...parsed.data, checkOnly: true }) });
    const recovered = await submit(makeHandler(), check);
    await checkCount(probe, "reconciliation");
    if (!recovered.ok || canonicalJson(recovered.result) !== expected) throw new Error("Check the reconciliation binding. It must return the original result.");
  }
  if (probe.countRecords && await probe.countRecords() !== 1) {
    throw new Error("Expected exactly one conversation record after replay. Store records by org, user and key.");
  }
}
