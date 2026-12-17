import { expect, test, type Locator, type Page } from "@playwright/test";
import { coalesceMoves, fieldsAfter, pointAt, tabTo } from "./harness-page";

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
  await pointAt(from);
  const end = await centre(to);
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

for (const [font, spacing] of [["the page's font", "normal"], ["a wide font", "0.1em"]] as const) {
  test(`the days stay where they are under a sweep while the summary under the dates changes, in ${font}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto("/harness.html?card=time-off");
    await page.addStyleTag({ content: `.to { letter-spacing: ${spacing}; }` });
    const skips = page.getByText("Skips Christmas Day and New Year's Day");
    expect(await skips.evaluate((line) => line.scrollWidth <= line.clientWidth && line.scrollHeight <= line.clientHeight)).toBe(true);
    const target = day(page, "Wednesday, December 30");
    const before = await target.boundingBox();
    await press(page, day(page, "Monday, December 28"), target);
    await expect(page.getByText("Uses 3 of your 12 days")).toBeVisible();
    await expect(skips).toHaveCount(0);
    expect(await target.boundingBox()).toEqual(before);
    await page.mouse.up();
  });
}

test("in a wide font on a phone, a date keeps its day and lets its weekday go", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/harness.html?card=time-off");
  await page.addStyleTag({ content: ".to { letter-spacing: 0.2em; }" });
  const value = page.getByRole("button", { name: "From Mon, Dec 21" }).locator("b");
  await expect(value.getByText("Dec 21", { exact: true })).toBeVisible();
  expect(await value.evaluate((b) => b.scrollWidth <= b.clientWidth)).toBe(true);
});

test("a sweep lands where the pointer lets go, even when the release comes before the page has drawn the last move", async ({ page }) => {
  await page.goto("/harness.html?card=time-off");
  const pointer = page.evaluate(() => new Promise<number>((resolve) => {
    document.addEventListener("pointerdown", (event) => { resolve(event.pointerId); }, { once: true });
  }));
  await press(page, day(page, "Tuesday, December 22"), day(page, "Monday, December 28"));
  await expect(day(page, "Monday, December 28")).toHaveAccessibleName(/last day off/u);
  const end = await centre(day(page, "Tuesday, December 29"));
  await page.getByRole("grid", { name: DATES }).evaluate((grid, { x, y, pointerId }) => {
    const init = { bubbles: true, isPrimary: true, pointerId, pointerType: "mouse", clientX: x, clientY: y, button: 0, buttons: 1 };
    grid.dispatchEvent(new PointerEvent("pointermove", init));
    grid.dispatchEvent(new PointerEvent("pointerup", { ...init, buttons: 0 }));
  }, { ...end, pointerId: await pointer });
  await page.mouse.up();
  await expect(page.getByTestId("fields")).toContainText('"from": "2026-12-22"');
  await expect(page.getByTestId("fields")).toContainText('"to": "2026-12-29"');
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

test("a quick sweep uses the release day even when move events were coalesced", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await coalesceMoves(page);
  expect(await fieldsAfter(page, "time-off", bySweep, "panel")).toEqual({ from: "2026-12-22", to: "2027-01-08" });
});
