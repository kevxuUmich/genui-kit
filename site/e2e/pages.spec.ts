import { expect, test } from "@playwright/test";
import { builtPages } from "./built";

test("base text is 13px on the landing page and in a page's prose, in both themes, with the root left at 16px", async ({ page }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe("13px");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe("16px");
    await page.goto("/docs");
    expect(await page.locator(".prose p").first().evaluate((p) => getComputedStyle(p).fontSize)).toBe("13px");
  }
});

test("an unknown page and a group with no page of its own answer 404 with the not-found page", async ({ page }) => {
  for (const path of ["/docs/no-such-page", "/governance/rules"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
  }
});

test("a trailing slash lands on the page without it", async ({ page }) => {
  const response = await page.goto("/docs/");
  expect(response?.status()).toBe(200);
  expect(new URL(page.url()).pathname).toBe("/docs");
});

test("no page logs an error or asks another origin for anything", async ({ page, baseURL }) => {
  const problems: string[] = [];
  const origin = new URL(baseURL ?? "").origin;
  page.on("console", (message) => { if (message.type() === "error") problems.push(`${page.url()}: ${message.text()}`); });
  page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
  page.on("request", (request) => { if (request.url().startsWith("http") && new URL(request.url()).origin !== origin) problems.push(`${page.url()} asked ${request.url()}`); });
  for (const path of ["/", ...builtPages()]) await page.goto(path, { waitUntil: "networkidle" });
  expect(problems).toEqual([]);
});
