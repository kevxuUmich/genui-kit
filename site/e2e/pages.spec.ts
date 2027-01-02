import { expect, test } from "@playwright/test";
import { builtPages } from "./built";
import { openPage } from "./open-page";

test("the reading column uses 15px prose and 13px labels without scaling the root in either theme", async ({ page }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe("13px");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe("16px");
    await page.goto("/docs");
    await expect(page.locator(".category")).toHaveCSS("font-size", "13px");
    await expect(page.locator("#nd-page .prose p").first()).toHaveCSS("font-size", "15px");
  }
});

test("an unknown page and a group with no page of its own answer 404 with the not-found page", async ({ page }) => {
  for (const path of ["/docs/no-such-page", "/governance/rules"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByRole("link", { name: "genui-kit home" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
  }
});

test("a trailing slash lands on the page without it", async ({ page }) => {
  const response = await page.goto("/docs/");
  expect(response?.status()).toBe(200);
  expect(new URL(page.url()).pathname).toBe("/docs");
});

test("no page logs an error or asks another origin for anything", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const problems: string[] = [];
  const origin = new URL(baseURL ?? "").origin;
  page.on("console", (message) => { if (message.type() === "error") problems.push(`${page.url()}: ${message.text()}`); });
  page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
  page.on("request", (request) => { if (request.url().startsWith("http") && new URL(request.url()).origin !== origin) problems.push(`${page.url()} asked ${request.url()}`); });
  for (const path of ["/", ...builtPages()]) await openPage(page, path);
  expect(problems).toEqual([]);
});

test("a page opened directly names the section the sidebar lists it under", async ({ page }) => {
  const sections = {
    "/": "Get started",
    "/docs": "Get started",
    "/docs/concepts/cards": "Concepts",
    "/docs/route": "Guides",
    "/docs/reference/server": "Reference",
    "/design-system": "Design system",
    "/design-system/look-alikes/mail": "Look-alikes",
    "/governance/rules/layers": "Rules",
  };
  for (const [path, section] of Object.entries(sections)) {
    await page.goto(path);
    await expect(page.locator(".category"), path).toHaveText(section);
  }
});
