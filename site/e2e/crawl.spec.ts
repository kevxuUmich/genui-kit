import { expect, test, type Page } from "@playwright/test";
import { AREAS, builtPages } from "./built";

async function internalLinks(page: Page, selector: string) {
  const hrefs = await page.locator(`${selector} a[href^="/"]`).evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
  return [...new Set(hrefs.map((href) => href.split("#")[0] ?? ""))].filter((href) => href !== "/");
}

test("the header leads to the three areas and each area's sidebar to all its pages, so every page is two clicks from home", async ({ page }) => {
  await page.goto("/");
  expect(await internalLinks(page, "#nd-nav")).toEqual(AREAS);
  const reached = new Set<string>();
  for (const area of AREAS) {
    await page.goto(area);
    expect(await internalLinks(page, "[data-header-tabs]")).toEqual(AREAS);
    for (const href of await internalLinks(page, "#nd-sidebar")) reached.add(href);
  }
  expect([...reached].sort()).toEqual(builtPages().sort());
});
