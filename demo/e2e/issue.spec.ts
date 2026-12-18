import { expect, test, type Page } from "@playwright/test";
import { coalesceMoves, fieldsAfter, pointAt, tabTo } from "./harness-page";

const NEW = /^ENG-142/u;
const issue = (page: Page) => page.getByRole("button", { name: NEW });
const lanes = (page: Page) => page.locator(".is-lanes");
const inColumn = (page: Page, column: string) => page.locator(`[data-column="${column}"] [data-flip]:not([data-flip="new"])`);

async function lift(page: Page, to: { x: number; y: number }): Promise<void> {
  await pointAt(issue(page));
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
}

async function underFirstOf(page: Page, column: string): Promise<{ x: number; y: number }> {
  const first = await inColumn(page, column).first().boundingBox();
  if (first === null) throw new Error(`The ${column} column has no issue drawn.`);
  return { x: first.x + first.width / 2, y: first.y + first.height * 0.85 };
}

const byPointer = async (page: Page) => {
  await lift(page, await underFirstOf(page, "rev"));
  await page.mouse.up();
};

const byKeyboard = async (page: Page) => {
  await tabTo(page, "button", NEW);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
};

test.describe("on a screen wide enough for the board", () => {
  test.use({ viewport: { width: 1280, height: 1000 } });

  for (const size of ["card", "panel"] as const) {
    test(`at ${size} size, a drag and the keyboard give the same status and position`, async ({ page }) => {
      const dragged = await fieldsAfter(page, "issue", byPointer, size);
      const keyed = await fieldsAfter(page, "issue", byKeyboard, size);
      expect(dragged).toMatchObject({ status: "rev", position: 1 });
      expect(keyed).toEqual(dragged);
    });
  }
});

test("the card shows the title, the description and the properties", async ({ page }) => {
  await page.goto("/harness.html?card=issue");
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Fix the login redirect");
  await expect(page.getByLabel("Description", { exact: true })).toHaveValue(/came from/u);
  const properties = page.getByRole("group", { name: "Properties" });
  await expect(properties).toContainText("Todo");
  await expect(properties).toContainText("High");
  await expect(properties).toContainText("Dana Lee");
  const neighbour = inColumn(page, "prog").first();
  await expect(neighbour).toContainText("ENG-140");
  await expect(neighbour).toContainText("Session expires during checkout");
});

test("Right moves the issue to the top of the next column, and the move is read out", async ({ page }) => {
  await page.goto("/harness.html?card=issue");
  await tabTo(page, "button", NEW);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("fields")).toContainText('"status": "prog"');
  await expect(page.locator("[aria-live=polite]")).toHaveText("In progress, 1 of 3.");
  await expect(issue(page)).toBeFocused();
  await expect(page.getByRole("group", { name: "Properties" })).toContainText("In progress");
});

test("after a drop the issue keeps the focus, ringed only when the keys moved it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/harness.html?card=issue");
  await byPointer(page);
  const ringed = () => issue(page).evaluate((element) => element === document.activeElement && element.matches(":focus-visible"));
  await expect(issue(page)).toBeFocused();
  expect(await ringed()).toBe(false);
  await page.keyboard.press("ArrowLeft");
  await expect(issue(page)).toBeFocused();
  expect(await ringed()).toBe(true);
});

test("Escape lets go of a drag and leaves the issue where it was", async ({ page }) => {
  await page.goto("/harness.html?card=issue");
  await lift(page, await underFirstOf(page, "prog"));
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.getByTestId("fields")).toContainText('"status": "todo"');
  await expect(page.getByTestId("fields")).toContainText('"position": 0');
});

test("a drag held at the board's edge scrolls it sideways", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/harness.html?card=issue");
  const board = await lanes(page).boundingBox();
  if (board === null) throw new Error("The board is not drawn.");
  await lift(page, { x: board.x + board.width - 8, y: board.y + 80 });
  await expect.poll(() => lanes(page).evaluate((element) => element.scrollLeft)).toBeGreaterThan(100);
  await page.mouse.up();
  await expect(page.getByTestId("fields")).not.toContainText('"status": "todo"');
});

test("without a panel, the card's board scrolls a column at a time, and follows the issue", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/harness.html?card=issue");
  expect(await lanes(page).evaluate((element) => getComputedStyle(element).scrollSnapType)).toBe("x mandatory");
  await tabTo(page, "button", NEW);
  for (const key of ["ArrowRight", "ArrowRight", "ArrowRight"]) await page.keyboard.press(key);
  await expect(page.getByTestId("fields")).toContainText('"status": "done"');
  await expect(issue(page)).toBeInViewport({ ratio: 1 });
});

test("a drop settles into place, and under reduced motion it lands at once", async ({ page }) => {
  const animationsAfterDrop = async () => {
    await page.goto("/harness.html?card=issue&size=panel");
    await lift(page, await underFirstOf(page, "prog"));
    await page.mouse.up();
    return page.evaluate(() => document.getAnimations().length);
  };
  expect(await animationsAfterDrop()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await animationsAfterDrop()).toBe(0);
  await expect(page.getByTestId("fields")).toContainText('"status": "prog"');
});

test("record mode draws the issue in its column, and nothing moves it", async ({ page }) => {
  await page.goto("/harness.html?card=issue&mode=record");
  await expect(page.locator('[data-column="todo"]')).toContainText("ENG-142");
  await expect(issue(page)).toHaveCount(0);
  await expect(page.getByLabel("Title", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Description", { exact: true })).toHaveAttribute("readonly", "");
});

test("a fast drop uses the release position even when move events were coalesced", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await coalesceMoves(page);
  expect(await fieldsAfter(page, "issue", byPointer, "panel")).toMatchObject({ status: "rev", position: 1 });
});
