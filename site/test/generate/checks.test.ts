import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { readChecks } from "../../generate/checks";
import { repoFile } from "../../generate/repo";

const at = (path: string) => fileURLToPath(new URL(`../fixtures/checks/${path}`, import.meta.url));

test("each step that runs something is a check, named, with the script an npm run stands for", () => {
  expect(readChecks(at("checks.yml"), at("manifest.json"))).toEqual([
    { job: "check", name: "Lint", run: "npm run lint", script: "eslint ." },
    { job: "check", name: "Tests", run: "npm test", script: "vitest run" },
    { job: "check", name: "Shell", run: "if [ -e x ]; then\n  exit 1\nfi" },
    { job: "visual", name: "npm run test:visual", run: "npm run test:visual", script: "node v.mjs" },
  ]);
});

test("the repo's CI lints, and runs the site's browser tests", () => {
  const checks = readChecks(repoFile(".github/workflows/checks.yml"), repoFile("package.json"));
  expect(checks).toContainEqual(expect.objectContaining({ job: "check", name: "Lint", run: "npm run lint" }));
  expect(checks.map(({ run }) => run)).toContain("npm run site:e2e");
});
