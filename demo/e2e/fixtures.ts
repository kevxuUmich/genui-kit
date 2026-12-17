import { test as base, type Route } from "@playwright/test";

export const capped = (route: Route) => route.fulfill({ status: 429, json: { error: "cap" } });

export const test = base.extend<{ scenes: "paused" | "playing"; noModels: undefined }>({
  scenes: ["paused", { option: true }],
  noModels: [
    async ({ page, scenes }, use) => {
      await page.route("**/api/genui", capped);
      if (scenes === "paused") await page.addInitScript(() => { sessionStorage.setItem("genui-kit.scenes", "paused"); });
      await use(undefined);
    },
    { auto: true },
  ],
});

export { expect } from "@playwright/test";
