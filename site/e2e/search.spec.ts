import { expect, test } from "@playwright/test";
import { openPage } from "./open-page";

test("Cmd or Ctrl and K opens search, and choosing the Quickstart's result for install opens it", async ({ page }) => {
  await openPage(page, "/governance");
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Search" });
  await dialog.getByRole("combobox", { name: "Search" }).fill("install");
  await dialog.getByRole("listbox", { name: "Search" }).getByRole("option", { name: /Quickstart$/u }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/docs");
  await expect(page.getByRole("heading", { level: 1, name: "Quickstart" })).toBeVisible();
});
