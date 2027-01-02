import { expect, test } from "@playwright/test";
import config from "../../demo/src/genui.config";
import { expectNoHorizontalOverflow } from "./layout";
import { openPage } from "./open-page";

test("each example selects its own tool and fits a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openPage(page, "/");
  const group = page.getByRole("group", { name: "Choose an action" });
  const actions = Object.values(config.actions);
  await expect(group.getByRole("button")).toHaveCount(actions.length);
  for (const { label, tool } of actions) {
    const button = group.getByRole("button", { name: label, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("main div[aria-live] code")).toHaveText(tool);
    await expectNoHorizontalOverflow(page);
  }
});

test("the introduction has a complete Markdown copy and a working mobile menu", async ({ page, request }) => {
  const copy = await request.get("/llms.mdx/index.md");
  expect(copy.ok()).toBe(true);
  const text = await copy.text();
  expect(text).toContain("npm install @kevinxu-cmd/genui-kit");
  expect(text).toContain("mail_send");
  expect(text).not.toMatch(/<(?:Install|Pathways|Examples)/u);
  await page.setViewportSize({ width: 390, height: 844 });
  await openPage(page, "/");
  await expect(page.locator("#nd-nav")).toHaveCSS("padding-inline-start", "16px");
  await expect(page.locator("#nd-nav").getByRole("link", { name: "Demo" })).toHaveAttribute("href", "https://demo.genuikit.dev");
  await page.getByRole("button", { name: "Navigation" }).click();
  await page.getByRole("link", { name: "Quickstart", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Quickstart", level: 1 })).toBeVisible();
});

test("the desktop reading layout keeps the active section, theme and search accessible", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await openPage(page, "/");
  await expect(page.getByRole("link", { name: "Docs", exact: true })).toHaveAttribute("aria-current", "location");
  await expect(page.locator("#nd-nav")).toHaveCSS("padding-inline-start", "20px");
  await expect(page.locator("#nd-sidebar [aria-current=page]")).toHaveText("Introduction");
  await expect(page.locator("#nd-toc a[data-active=true]")).toHaveText("Overview");
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/u);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Search" })).toBeVisible();
});

test("the install command stays on one line when the tablet sidebar appears", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openPage(page, "/");
  const command = page.getByRole("link", { name: /Quickstart.*Build your first card/u }).locator("code");
  await expect(command).toHaveText("npm install @kevinxu-cmd/genui-kit");
  expect(await command.evaluate((element) => element.scrollHeight)).toBeLessThanOrEqual(24);
});
