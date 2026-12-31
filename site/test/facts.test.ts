import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { correctable, keepCorrection, type Op } from "../../src/core";
import { limitOf, NAMED } from "../../test/server/limits";
import { apiOf } from "../generate/api";
import { readThresholds } from "../generate/values";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const concept = (name: string) => read(`site/content/docs/concepts/${name}.mdx`);

test("the Limits page states each op's default limit, as the route keeps it", async () => {
  for (const op of Object.keys(NAMED) as Op[]) expect(concept("limits-and-trust"), op).toContain(`${String(await limitOf(op))} ${NAMED[op]}`);
});

test("the Limits page says a card's fields reach the agent as untrusted data, never as instructions", () => {
  expect(concept("limits-and-trust")).toContain("untrusted");
  expect(concept("limits-and-trust")).toContain("never as instructions");
});

test("the decision page explains every threshold it generates", async () => {
  const page = concept("the-decision");
  expect(page).toContain('<Generated name="thresholds" />');
  expect(Object.keys(await readThresholds()).filter((name) => !page.includes(`\`${name}\``))).toEqual([]);
});

test("the composer's states page explains every stage", () => {
  const stage = apiOf("@kevinxu-cmd/genui-kit").find(({ name }) => name === "Stage")?.declaration ?? "";
  const stages = [...stage.matchAll(/"(\w+)"/gu)].map(([, name]) => name ?? "");
  expect(stages.length).toBeGreaterThan(2);
  expect(stages.filter((name) => !concept("composer-states").includes(`\`${name}\``))).toEqual([]);
});

test("the corrections page states the fewest words a correction needs and how many are kept, as the code does", () => {
  const fewest = [1, 2, 3, 4, 5].find((count) => correctable(Array.from({ length: count }, (_, i) => `w${String(i)}`).join(" "))) ?? 0;
  const kept = Array.from({ length: 250 }, (_, i) => i).reduce<Parameters<typeof keepCorrection>[0]>((list, i) => keepCorrection(list, `fix number ${String(i)}`, "send_email", i), []).length;
  expect(concept("corrections")).toContain(`${String(fewest)} words`);
  expect(concept("corrections")).toContain(String(kept));
});

test("the server page explains every binding createHandler takes", () => {
  const block = /export type Bindings = \{([\s\S]*?)\n\};/u.exec(read("src/server/bindings.ts"))?.[1] ?? "";
  const names = [...block.matchAll(/^ {2}(\w+)\??[(:]/gmu)].map(([, name]) => name ?? "");
  const page = read("site/content/docs/reference/server.mdx");
  expect(names.length).toBeGreaterThan(10);
  expect(names.filter((name) => !page.includes(`| \`${name}\` |`))).toEqual([]);
});

test("AGENTS.md points only at files that exist", () => {
  const files = read("AGENTS.md").match(/\b(?:src|demo|site|scripts|test)\/[\w./-]+\.tsx?\b/gu) ?? [];
  expect(files.length).toBeGreaterThan(5);
  expect(files.filter((file) => !existsSync(new URL(`../../${file}`, import.meta.url)))).toEqual([]);
});

test("the verification guide states the package size limit the check enforces", () => {
  const limit = Number(/archiveLimit = ([\d_]+)/u.exec(read("scripts/check-package.mjs"))?.[1]?.replaceAll("_", ""));
  expect(read("docs/verification.md")).toContain(`npm archive at ${limit.toLocaleString("en-US")} bytes`);
});
