import { expect, test, type Locator, type Page } from "@playwright/test";
import { fieldsAfter, pointAt, tabTo, type Size } from "./harness-page";

type Box = { x: number; y: number; width: number; height: number };

const EVENT = /^Lunch with Sam/u;
const event = (page: Page) => page.getByRole("button", { name: EVENT });

async function boxOf(locator: Locator): Promise<Box> {
  await pointAt(locator);
  const box = await locator.boundingBox();
  if (box === null) throw new Error("The element is not drawn.");
  return box;
}

async function drag(page: Page, x: number, y: number, dx: number, dy: number): Promise<void> {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.mouse.up();
}

const byKeyboard = async (page: Page) => {
  await tabTo(page, "button", EVENT);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("ArrowLeft");
};

const pointer: Record<Size, (page: Page) => Promise<void>> = {
  card: async (page) => {
    const block = await boxOf(event(page));
    await drag(page, block.x + block.width * 0.3, block.y + block.height / 2, block.width / 2, 0);
    const handle = await boxOf(event(page).locator("[data-handle]"));
    await drag(page, handle.x + handle.width / 2, handle.y + handle.height / 2, block.width / 4, 0);
    await page.getByRole("button", { name: "Thu 17", exact: true }).click();
  },
  panel: async (page) => {
    const block = await boxOf(event(page));
    await drag(page, block.x + block.width / 2, block.y + block.height * 0.3, 0, block.height / 2);
    const handle = await boxOf(event(page).locator("[data-handle]"));
    await drag(page, handle.x + handle.width / 2, handle.y + handle.height / 2, 0, block.height / 4);
    const moved = await boxOf(event(page));
    await drag(page, moved.x + moved.width / 2, moved.y + moved.height * 0.3, -moved.width, 0);
  },
};

test.describe("with motion reduced, so every box is where it lands", () => {
  test.use({ reducedMotion: "reduce" });

  for (const size of ["card", "panel"] as const) {
    test(`at ${size} size, the keyboard and a pointer drag give the same start and end`, async ({ page }) => {
      const byPointer = await fieldsAfter(page, "event", pointer[size], size);
      expect(byPointer).toMatchObject({ title: "Lunch with Sam", start: { dateTime: "2026-12-17T12:30" }, end: { dateTime: "2026-12-17T13:45" } });
      expect(await fieldsAfter(page, "event", byKeyboard, size)).toEqual(byPointer);
    });
  }
});

test("the clash line changes as the event crosses a busy time, and each move is read out", async ({ page }) => {
  await page.goto("/harness.html?card=event");
  await expect(page.getByText("Both free", { exact: true })).toBeVisible();
  await tabTo(page, "button", EVENT);
  for (let presses = 0; presses < 3; presses += 1) await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Overlaps Sam's busy time", { exact: true })).toBeVisible();
  await expect(page.locator("[aria-live=polite]")).toHaveText("Friday, December 18, 12:45 to 1:45 PM. Overlaps Sam's busy time.");
  for (let presses = 0; presses < 5; presses += 1) await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Overlaps Demo and Sam's busy time", { exact: true })).toBeVisible();
});

test("a short event keeps its start time in the timeline at either end of the day", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/harness.html?card=event");
  const block = event(page);
  await expect(block).toBeVisible();
  for (const [start, end, label] of [["09:00", "09:15", "9 AM"], ["16:45", "17:00", "4:45 PM"]] as const) {
    await page.evaluate(([from, to]) => {
      const time = (value: string) => ({ dateTime: `2026-12-18T${value}`, timeZone: "America/New_York" });
      window.harness.fill({ start: time(from), end: time(to) });
    }, [start, end] as const);
    const time = block.getByText(label, { exact: true });
    await expect(time).toBeVisible();
    const track = await boxOf(page.locator(".ev-track"));
    const text = await boxOf(time);
    expect(text.x).toBeGreaterThanOrEqual(track.x);
    expect(text.x + text.width).toBeLessThanOrEqual(track.x + track.width);
  }
});

test("a drag changes the fields only where it lands", async ({ page }) => {
  await page.goto("/harness.html?card=event");
  const block = await boxOf(event(page));
  await page.mouse.move(block.x + block.width * 0.3, block.y + block.height / 2);
  await page.mouse.down();
  await page.mouse.move(block.x + block.width * 1.3, block.y + block.height / 2, { steps: 8 });
  await expect(page.getByTestId("fields")).not.toContainText("T14:00");
  await page.mouse.up();
  await expect(page.getByTestId("fields")).toContainText('"dateTime": "2026-12-18T14:00"');
});

test("under reduced motion the event lands at once", async ({ page }) => {
  await page.goto("/harness.html?card=event");
  expect(await event(page).evaluate((element) => getComputedStyle(element).transitionDuration)).not.toBe("0s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await event(page).evaluate((element) => getComputedStyle(element).transitionDuration)).toBe("0s");
});

test("record mode draws the event where it ran, and nothing moves it", async ({ page }) => {
  await page.goto("/harness.html?card=event&mode=record");
  await expect(page.locator("[data-event]")).toBeVisible();
  await expect(event(page)).toHaveCount(0);
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Lunch with Sam");
  await expect(page.getByLabel("Title", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Title", { exact: true })).toHaveAttribute("placeholder", "No title");
  await expect(page.getByRole("button", { name: "Thu 17", exact: true })).toBeDisabled();
});
