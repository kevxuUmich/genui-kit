import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { createJiti } from "jiti";
import { canConfirm, createOfflineMatcher, initialComposer, readNdjson, reduce } from "../dist/index.js";
import cases from "../demo/genui.eval.json" with { type: "json" };
import { distribution } from "./limits.mjs";

const load = createJiti(import.meta.url);
const { default: config } = await load.import("../demo/src/genui.config.ts");
const { localRoute } = await load.import("../demo/src/local-route.ts");
const match = createOfflineMatcher(config);
const route = localRoute(() => new Date("2026-12-16T15:00:00Z"));
const change = (state, event) => reduce(state, event, config);
const message = "tell the team standup moved to 10:30";
const action = "post_message";

function typing(i) {
  const { text } = cases[i % cases.length];
  let state = initialComposer;
  for (let n = 1; n <= text.length; n++) {
    const prefix = text.slice(0, n);
    state = change(state, { type: "typed", text: prefix });
    state = change(state, { type: "decided", text: prefix, decision: match(prefix) });
  }
  assert.equal(state.text, text);
  assert.ok(state.decision);
}

const previous = message.padEnd(2000, "x");
const forced = change(change(initialComposer, { type: "typed", text: previous }), { type: "forced", action });

function revision() {
  const text = previous.slice(0, -1) + "y";
  const revised = change(forced, { type: "typed", text });
  const next = change(revised, { type: "decided", text, decision: match(text) });
  assert.equal(next.card?.action, action);
  assert.equal(next.memory, forced.memory);
}

async function streamed() {
  const request = new globalThis.Request("https://local.invalid/api/genui", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ op: "fill", text: message, action, timeZone: "America/New_York" }),
  });
  const response = await route(request);
  assert.equal(response.status, 200);
  const open = change(initialComposer, { type: "typed", text: message });
  const card = change(change(open, { type: "forced", action }), { type: "opened", key: "benchmark" });
  let state = change(card, { type: "fillStarted", text: message, action });
  for await (const line of readNdjson(response.body)) state = change(state, { type: "fillLine", text: message, action, line });
  assert.equal(state.card?.fill?.status, "done");
  assert.ok(canConfirm(state.card, config));
}

async function measure(name, run, count, limit) {
  for (let i = 0; i < 25; i++) await run(i);
  const samples = [];
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    await run(i);
    samples.push(performance.now() - start);
  }
  const { median, p95 } = distribution(samples);
  return { name, actual: p95, median, limit, unit: "ms" };
}

export async function timings() {
  return [
    await measure("Offline typing per message", typing, cases.length * 5, 3),
    await measure("Revise a 2000-character forced choice", revision, 500, 1),
    await measure("Local streamed fill to confirmable card", streamed, 300, 3),
  ];
}
