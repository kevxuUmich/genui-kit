import { expect, test } from "@playwright/test";
import { readChecks } from "../generate/checks";
import { layers, readLint } from "../generate/lint";
import { repoFile } from "../generate/repo";

const GENERATED = ["/governance/rules/lint-rules", "/governance/rules/layers", "/governance/checks/ci"];

test("each generated page carries everything its generator read", async ({ page }) => {
  const { house } = await readLint(repoFile("eslint.config.mjs"));
  const checks = readChecks(repoFile(".github/workflows/checks.yml"), repoFile("package.json"));
  const expected: Record<string, string[]> = {
    "/governance/rules/lint-rules": house.flatMap(({ messages }) => messages),
    "/governance/rules/layers": layers(house).flatMap(({ messages }) => messages),
    "/governance/checks/ci": checks.map(({ name }) => name),
  };
  for (const [path, parts] of Object.entries(expected)) {
    await page.goto(path);
    const text = await page.locator("#nd-page").innerText();
    expect(parts.filter((part) => !text.includes(part)), path).toEqual([]);
  }
});

test("on a phone, no generated page scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const path of GENERATED) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
  }
});

test("search finds words only a generator wrote", async ({ page }) => {
  await page.goto("/docs", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("dialog").getByRole("combobox").fill("bottom layer");
  await expect(page.getByRole("dialog").getByRole("option", { name: /Lint rules|Layers/u }).first()).toBeVisible();
});

test("the Markdown for agents carries the generated words", async ({ request }) => {
  expect(await (await request.get("/llms.mdx/governance/rules/lint-rules.md")).text()).toContain("src/core is the bottom layer");
});
