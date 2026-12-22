import { expect, test } from "./fixtures";

test("the sidebar follows the system until a theme is chosen and remembers the choice", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const light = page.getByRole("button", { name: "Switch to light mode" });
  const dark = page.getByRole("button", { name: "Switch to dark mode" });
  await expect(dark).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await light.click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await dark.click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
});
