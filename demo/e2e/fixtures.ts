import { test as base, type Route } from "@playwright/test";

export const capped = (route: Route) => route.fulfill({ status: 429, json: { error: "cap" } });

export const test = base.extend<{ noModels: undefined }>({
  noModels: [
    async ({ page }, use) => {
      await page.route("**/api/genui", capped);
      await use(undefined);
    },
    { auto: true },
  ],
});

export { expect } from "@playwright/test";
