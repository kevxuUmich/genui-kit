import { expect, test, type Locator, type Page } from "@playwright/test";
import { fieldsAfter, tabTo } from "./harness-page";

const DATES = "Dates off";
const day = (page: Page, name: string) => page.getByRole("gridcell", { name: new RegExp(`^${name}`, "u") });
const month = (page: Page, name: string) => page.locator(`[data-month="${name}"]`);
const edge = (page: Page, name: "From" | "To") => page.getByRole("button", { name: new RegExp(`^${name}`, "u") });

async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("The day is not drawn.");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function press(page: Page, from: Locator, to: Locator): Promise<void> {
  const start = await centre(from);
  const end = await centre(to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
}

const bySweep = async (page: Page) => {
  await press(page, day(page, "Tuesday, December 22"), day(page, "Friday, January 8"));
  await page.mouse.up();
};

const byKeyboard = async (page: Page) => {
  await tabTo(page, "grid", DATES);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
};

test.describe("on a screen tall enough for both months", () => {
  test.use({ viewport: { width: 1280, height: 1000 } });

  for (const size of ["card", "panel"] as const) {
    test(`at ${size} size, a sweep and the keyboard give the same from and to`, async ({ page }) => {
      const swept = await fieldsAfter(page, "time-off", bySweep, size);
      expect(swept).toEqual({ from: "2026-12-22", to: "2027-01-08" });
      expect(await fieldsAfter(page, "time-off", byKeyboard, size)).toEqual(swept);
    });
  }
});

test("the second month shows only where the card is wide enough", async ({ page }) => {
  await page.goto("/harness.html?card=time-off");
  await expect(month(page, "2027-01")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(month(page, "2027-01")).toBeHidden();
  await expect(month(page, "2026-12")).toBeVisible();
});

test("on a phone, switching to To turns to its month, and the keys move it there", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/harness.html?card=time-off");
  await tabTo(page, "grid", DATES);
  await page.keyboard.press("Enter");
  await expect(edge(page, "To")).toHaveAttribute("aria-pressed", "true");
  await expect(month(page, "2027-01")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("fields")).toContainText('"to": "2027-01-02"');
});

test("a tap places the active edge and hands over to the other", async ({ page }) => {
  await page.goto("/harness.html?card=time-off");
  await day(page, "Wednesday, December 23").click();
  await expect(edge(page, "To")).toHaveAttribute("aria-pressed", "true");
  await day(page, "Wednesday, December 30").click();
  await expect(page.getByTestId("fields")).toContainText('"from": "2026-12-23"');
  await expect(page.getByTestId("fields")).toContainText('"to": "2026-12-30"');
});

test("past days cannot be picked, and the keys stop at today", async ({ page }) => {
  await page.goto("/harness.html?card=time-off");
  await expect(day(page, "Tuesday, December 15")).toHaveAttribute("aria-disabled", "true");
  await day(page, "Tuesday, December 15").click({ force: true });
  await expect(page.getByTestId("fields")).toContainText('"from": "2026-12-21"');
  await tabTo(page, "grid", DATES);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("fields")).toContainText('"from": "2026-12-16"');
});

test("each move is read out with the days it uses", async ({ page }) => {
  await page.goto("/harness.html?card=time-off");
  await expect(page.getByText("Uses 8 of your 12 days", { exact: true })).toBeVisible();
  await expect(page.getByText("Skips Christmas Day and New Year's Day", { exact: true })).toBeVisible();
  await tabTo(page, "grid", DATES);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("[aria-live=polite]")).toHaveText("Tuesday, December 22 to Friday, January 1. Uses 7 of your 12 days.");
  await expect(page.getByText("Uses 7 of your 12 days", { exact: true })).toBeVisible();
});

test("the day the keys move to is ringed at once, with no fade", async ({ page }) => {
  await page.goto("/harness.html?card=time-off&size=panel");
  await tabTo(page, "grid", DATES);
  await page.keyboard.press("ArrowRight");
  const ring = await page.locator(".to-day[data-active] .to-num").evaluate((num) => getComputedStyle(num).boxShadow);
  expect(ring).toContain("0px 0px 0px 4px");
});

test("Escape lets go of a sweep and leaves the dates as they were", async ({ page }) => {
  await page.goto("/harness.html?card=time-off");
  await press(page, day(page, "Tuesday, December 22"), day(page, "Tuesday, December 29"));
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.getByTestId("fields")).toContainText('"from": "2026-12-21"');
  await expect(page.getByTestId("fields")).toContainText('"to": "2027-01-01"');
});

test("the days stay where they are under a sweep while the summary under the dates changes", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/harness.html?card=time-off");
  const target = day(page, "Wednesday, December 30");
  const before = await target.boundingBox();
  await press(page, day(page, "Monday, December 28"), target);
  await expect(page.getByText("Uses 3 of your 12 days")).toBeVisible();
  await expect(page.getByText("Skips Christmas Day and New Year's Day")).toHaveCount(0);
  expect(await target.boundingBox()).toEqual(before);
  await page.mouse.up();
});

test("the panel names who else is out, and the card leaves them to it", async ({ page }) => {
  await page.goto("/harness.html?card=time-off&size=panel");
  await expect(page.getByText("Dana Lee", { exact: true })).toBeVisible();
  await expect(page.getByText("Priya Shah", { exact: true })).toBeVisible();
  await expect(day(page, "Wednesday, December 23")).toHaveAccessibleName(/Dana Lee is out/u);
  await page.goto("/harness.html?card=time-off");
  await expect(page.getByText("Dana Lee", { exact: true })).toHaveCount(0);
});

test("record mode draws the dates that ran, and nothing moves them", async ({ page }) => {
  await page.goto("/harness.html?card=time-off&mode=record");
  await expect(month(page, "2026-12")).toBeVisible();
  await expect(page.getByRole("grid")).toHaveCount(0);
  await expect(edge(page, "From")).toHaveCount(0);
  await expect(page.getByText("Mon, Dec 21", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Note", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Note", { exact: true })).toHaveAttribute("placeholder", "No note");
});
