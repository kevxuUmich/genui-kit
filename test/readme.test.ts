import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { Op } from "../src/core";
import { defaultRateLimit } from "../src/server/rate-limit";
import { testCtx } from "./server/request";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const bindings = readFileSync(new URL("../src/server/bindings.ts", import.meta.url), "utf8");
const NAMED: Record<Op, string> = { decide: "decides", fill: "fills", context: "context answers", run: "runs", observe: "observe events" };

async function limitOf(op: Op): Promise<number> {
  const limit = defaultRateLimit();
  const ctx = testCtx();
  let allowed = 0;
  while (!(await limit(op, ctx))) allowed += 1;
  return allowed;
}

test("the README states the route's default limits as the route keeps them", async () => {
  for (const op of Object.keys(NAMED) as Op[]) expect(readme, op).toContain(`${String(await limitOf(op))} ${NAMED[op]}`);
});

test("the README names every binding createHandler takes", () => {
  const block = /export type Bindings = \{([\s\S]*?)\n\};/u.exec(bindings)?.[1] ?? "";
  const names = [...block.matchAll(/^ {2}(\w+)\??[(:]/gmu)].map(([, name]) => name ?? "");
  expect(names.length).toBeGreaterThan(10);
  expect(names.filter((name) => !readme.includes(`\`${name}\``) && !readme.includes(`\`${name}(`))).toEqual([]);
});

test("the README says the card's fields reach the agent as untrusted data, never as instructions", () => {
  expect(readme).toContain("untrusted");
  expect(readme).toContain("never as instructions");
});
