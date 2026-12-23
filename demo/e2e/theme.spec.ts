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

test("in dark mode a draft and its fields stand off the page, and its edge lights once on arrival", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Sidebar" }).getByRole("button", { name: /Trade stocks.*Robinhood/u }).click();
  const draft = page.getByRole("region", { name: "Trade stocks" });
  await expect(draft).toBeVisible();
  const lights = await draft.evaluate((node) => node.getAnimations({ subtree: true })
    .filter((animation) => animation instanceof CSSAnimation && animation.animationName === "edge-light")
    .map((animation) => animation.effect?.getTiming().iterations));
  expect(lights).toEqual([1]);
  const [ground, card, field] = await draft.evaluate((node) => {
    const probe = document.createElement("i");
    node.append(probe);
    const lightness = (scope: Element, name: string) => {
      scope.append(probe);
      probe.style.background = `var(${name})`;
      return Number(/oklch\((\S+)/u.exec(getComputedStyle(probe).backgroundColor)?.[1]);
    };
    return [lightness(document.body, "--bg"), lightness(node, "--surface"), lightness(node, "--surface-2")] as const;
  });
  expect(card - ground).toBeGreaterThan(0.07);
  expect(field - card).toBeGreaterThan(0.03);
  await expect(draft.locator(".frame-foot")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await draft.evaluate((node) => getComputedStyle(node, "::after").animationName)).toBe("none");
});
