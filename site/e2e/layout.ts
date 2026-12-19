import { expect, type Page } from "@playwright/test";

export async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, availableWidth } = await page.evaluate(() => {
    const { scrollWidth, offsetWidth } = document.documentElement;
    return { scrollWidth, availableWidth: Math.min(offsetWidth, window.innerWidth) };
  });
  expect(scrollWidth, page.url()).toBeLessThanOrEqual(availableWidth);
}
