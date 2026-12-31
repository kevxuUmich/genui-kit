import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { SOURCES } from "../../demo/aliases.ts";
import { apiOf } from "../generate/api";
import { readUsage } from "../generate/values";

const PAGES: Record<string, string> = {
  "@kevinxu-cmd/genui-kit": "genui-kit",
  "@kevinxu-cmd/genui-kit/server": "server",
  "@kevinxu-cmd/genui-kit/server/testing": "server",
  "@kevinxu-cmd/genui-kit/server/typesafe": "server",
  "@kevinxu-cmd/genui-kit/server/gemini": "server",
  "@kevinxu-cmd/genui-kit/server/claude": "server",
  "@kevinxu-cmd/genui-kit/react": "react",
};
const page = (name: string) => readFileSync(new URL(`../content/docs/reference/${name}.mdx`, import.meta.url), "utf8");

test("every entry the package exports has a reference page", () => {
  expect(Object.keys(PAGES).sort()).toEqual(Object.keys(SOURCES).sort());
});

test.each(Object.entries(PAGES))("every export of %s has a section on its page, with its declaration generated", (entry, name) => {
  const text = page(name);
  const missing = apiOf(entry).map((api) => api.name).filter((api) => !text.includes(`### \`${api}\``) || !text.includes(`<Generated name="api" entry="${entry}" export="${api}" />`));
  expect(missing).toEqual([]);
});

test("every flag in the CLI's usage is explained on the CLI page", async () => {
  const flags = [...(await readUsage()).matchAll(/--[a-z-]+/gu)].map(([flag]) => flag);
  expect(flags.length).toBeGreaterThan(4);
  expect(flags.filter((flag) => !page("cli").includes(`\`${flag}\``))).toEqual([]);
});

test("every op the route answers has a section on the protocol page", () => {
  const op = apiOf("@kevinxu-cmd/genui-kit").find(({ name }) => name === "Op")?.declaration ?? "";
  const ops = [...op.matchAll(/"(\w+)"/gu)].map(([, name]) => name ?? "");
  expect(ops).toEqual(["decide", "fill", "context", "run", "observe", "generate", "design", "draw", "allowances", "grant", "revoke", "undo"]);
  expect(ops.filter((name) => !page("protocol").includes(`## \`${name}\``))).toEqual([]);
});
