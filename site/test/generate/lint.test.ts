import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { layers, readLint, renderLint } from "../../generate/lint";
import { repoFile } from "../../generate/repo";
import { textOf } from "./text";

const FIXTURE = fileURLToPath(new URL("../fixtures/lint/lint-config.mjs", import.meta.url));

test("the repo's own rules are those it sets with options or from its own plugin, each with where it applies and what it says", async () => {
  const { house } = await readLint(FIXTURE);
  expect(house).toEqual([
    { id: "local/no-x", files: [], ignores: [], messages: ["Say it in a name."], options: [] },
    { id: "no-restricted-imports", files: ["src/core/**"], ignores: ["**/*.test.*"], messages: ["Core runs anywhere."], options: [{ patterns: [{ regex: "^node:", message: "Core runs anywhere." }] }] },
    { id: "max-lines", files: ["src/** and **/*.tsx"], ignores: [], messages: [], options: [{ max: 300 }] },
  ]);
});

test("rules from a named preset, and rules set with a severity alone, count with the presets, and a rule turned off counts nowhere", async () => {
  expect((await readLint(FIXTURE)).presets).toEqual([{ plugin: "eslint", rules: 3 }]);
});

test("layers are the repo's own import restrictions", async () => {
  expect(layers((await readLint(FIXTURE)).house).map(({ id }) => id)).toEqual(["no-restricted-imports"]);
});

test("the page names every scope, rule and message, and says Every file for a rule with no files", async () => {
  const text = textOf(renderLint(await readLint(FIXTURE)));
  for (const part of ["Every file", "src/core/**", "local/no-x", "Say it in a name.", "Core runs anywhere.", "max-lines"]) expect(text).toContain(part);
});

test("the repo's config gives the core layer's message, the no-comments message, and no rule of typescript-eslint's presets as its own", async () => {
  const { house } = await readLint(repoFile("eslint.config.mjs"));
  expect(house.find(({ id, files }) => id === "no-restricted-imports" && files.includes("src/core/**"))?.messages.join(" ")).toContain("src/core is the bottom layer");
  expect(house.find(({ id }) => id === "genui/no-comments")?.messages.join(" ")).toContain("Say it in a name, a type or a test.");
  expect(house.map(({ id }) => id)).not.toContain("@typescript-eslint/ban-ts-comment");
  expect(layers(house).flatMap(({ files }) => files)).toEqual(expect.arrayContaining(["src/core/**", "src/server/**", "src/react/**", "src/cli/**", "demo/cards/**"]));
});

test("the recommended React hooks rules count as a preset", async () => {
  const { house, presets } = await readLint(repoFile("eslint.config.mjs"));
  expect(presets.map(({ plugin }) => plugin)).toContain("react-hooks");
  expect(house.some(({ id }) => id.startsWith("react-hooks/"))).toBe(false);
});
