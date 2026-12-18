import { expect, test } from "@playwright/test";

test("the reference shows the handler signature and fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const name of ["server", "genui-kit", "react", "cli", "protocol"]) {
    await page.goto(`/docs/reference/${name}`);
    if (name === "server") await expect(page.locator("pre").filter({ hasText: "function createHandler(" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), name).toBe(true);
  }
});
