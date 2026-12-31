import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import pkg from "../../package.json" with { type: "json" };
import tsup from "../../tsup.config";
import root from "../../vitest.config";
import { SOURCES, viteAliases } from "../aliases";
import app from "../tsconfig.app.json" with { type: "json" };
import node from "../tsconfig.node.json" with { type: "json" };
import worker from "../tsconfig.worker.json" with { type: "json" };
import vite from "../vite.config";

const specifier = (key: string) => (key === "." ? pkg.name : pkg.name + key.slice(1));
const entryOf = (built: string) => built.replace(/^\.\/dist\//u, "").replace(/\.js$/u, "");

function demoAliases(): unknown {
  const projects: unknown[] = root.test?.projects ?? [];
  const demo = projects.find((project) => JSON.stringify(project).includes('"name":"demo"'));
  return typeof demo === "object" && demo !== null && "resolve" in demo && typeof demo.resolve === "object" && demo.resolve !== null && "alias" in demo.resolve
    ? demo.resolve.alias
    : undefined;
}

test("the alias map, Vite and TypeScript agree with package.json's exports", () => {
  const entries: Record<string, string> = typeof tsup === "object" && !Array.isArray(tsup) && typeof tsup.entry === "object" && !Array.isArray(tsup.entry) ? tsup.entry : {};
  const exported = Object.entries(pkg.exports).flatMap(([key, entry]) => (typeof entry === "string" ? [] : [[specifier(key), entries[entryOf(entry.import.default)]]]));
  expect(SOURCES).toEqual(Object.fromEntries(exported));
  for (const { compilerOptions } of [app, node, worker]) expect(compilerOptions.paths).toEqual(Object.fromEntries(Object.entries(SOURCES).map(([name, path]) => [name, [`../${path}`]])));
  expect(viteAliases.map(({ replacement }) => existsSync(replacement))).toEqual(viteAliases.map(() => true));
  for (const mode of ["production", "static"]) {
    const aliases = vite({ mode, command: "build" }).resolve?.alias;
    expect(aliases).toEqual([...viteAliases, { find: /^zod\/mini$/u, replacement: "zod" }]);
  }
  expect(demoAliases()).toEqual(viteAliases);
});
