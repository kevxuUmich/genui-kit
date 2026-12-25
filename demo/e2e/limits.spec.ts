import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { tabTo } from "./harness-page";

const feed = (page: Page) => page.getByRole("region", { name: /^Needs a decision/u });
const order = (page: Page) => feed(page).getByRole("article", { name: "Reorder Crew socks, 6 pairs" });
const alone = (page: Page) => page.getByRole("region", { name: /^What your agent can do alone/u });
const receipts = (page: Page) => page.getByRole("list", { name: /^Done today/u }).getByRole("listitem");
const next = (page: Page) => alone(page).getByRole("button", { name: "Simulate the next reorder" });

test("a reorder is allowed, runs alone, stops at the total and stops again once the limit is taken back", async ({ page }) => {
  await page.goto("/");
  await expect(order(page)).toContainText("Stopped because it spends $16.99.");
  await expect(alone(page)).toContainText("Only what is private and can be undone.");
  await order(page).getByRole("button", { name: "Let the agent reorder these" }).click();
  await order(page).getByRole("button", { name: "Confirm and allow" }).click();
  await expect(order(page)).toHaveCount(0);
  await expect(alone(page).getByRole("heading")).toBeFocused();
  await expect(alone(page).getByRole("status")).toHaveText("The agent can now reorder Crew socks, 6 pairs without asking you.");
  const limit = alone(page).getByRole("listitem");
  await expect(limit).toContainText("Up to $20 each");
  await expect(limit).toContainText("$0 of $60 used · 0 of 10 times · last 30 days");
  await expect(receipts(page).last()).not.toContainText("Nobody approved this");

  for (const used of ["$16.99", "$33.98", "$50.97"]) {
    await next(page).click();
    await expect(receipts(page).last()).toContainText(`Nobody approved this. It ran inside your limit: ${used} of $60 used.`);
    await expect(limit).toContainText(`${used} of $60 used`);
  }
  await expect(order(page)).toHaveCount(0);

  await next(page).click();
  await expect(order(page)).toContainText("Stopped because it would pass your $60 limit.");
  await expect(alone(page).getByRole("status")).toHaveText("Stopped because it would pass your $60 limit. It needs your decision.");
  await expect(receipts(page).filter({ hasText: "It ran inside your limit" })).toHaveCount(3);

  await order(page).getByRole("button", { name: "Let the agent reorder these" }).click();
  await order(page).getByLabel("Up to, in total").fill("40");
  await order(page).getByRole("button", { name: "Confirm and allow" }).click();
  await expect(limit).toHaveCount(1);
  await expect(limit).toContainText("$0 of $40 used · 0 of 10 times · last 30 days");

  await alone(page).getByRole("button", { name: "Take back Reorder Crew socks, 6 pairs" }).click();
  await expect(alone(page).getByRole("listitem")).toHaveCount(0);
  await expect(alone(page).getByRole("heading")).toBeFocused();
  await next(page).click();
  await expect(order(page)).toHaveCount(1);
  await expect(order(page)).toContainText("Stopped because it spends $16.99.");
  await expect(receipts(page).filter({ hasText: "It ran inside your limit" })).toHaveCount(3);
});

test("the limit form works from the keyboard, explains a bad number and gives focus back on Cancel", async ({ page }) => {
  await page.goto("/");
  await order(page).focus();
  await tabTo(page, "button", "Let the agent reorder these");
  await page.keyboard.press("Enter");
  const form = order(page).getByRole("form", { name: "Let the agent reorder Crew socks, 6 pairs" });
  const each = form.getByLabel("Up to, each time");
  const total = form.getByLabel("Up to, in total");
  await expect(each).toBeFocused();
  await expect(each).toHaveValue("20");
  await expect(form.getByLabel("Every")).toHaveValue("30");
  await expect(form.getByLabel("At most")).toHaveValue("10");
  await tabTo(page, "button", "Cancel");
  await page.keyboard.press("Enter");
  await expect(order(page).getByRole("button", { name: "Let the agent reorder these" })).toBeFocused();

  await page.keyboard.press("Enter");
  await total.fill("5");
  await expect(total).toHaveAccessibleDescription("The total has to be at least the amount for each time.");
  await expect(form.getByRole("button", { name: "Confirm and allow" })).toBeDisabled();
  await total.press("Enter");
  await expect(form).toBeVisible();
  await total.fill("40");
  await total.press("Enter");
  await expect(alone(page).getByRole("listitem")).toContainText("$0 of $40 used");
});

test("a reply can be limited to its one recipient, and the move offers no limit", async ({ page }) => {
  await page.goto("/");
  const move = feed(page).getByRole("article", { name: "Move Standup to 10:30" });
  await expect(move.getByRole("button", { name: /^Let the agent/u })).toHaveCount(0);
  const reply = feed(page).getByRole("article", { name: "Reply to Priya Shah" });
  await reply.getByRole("button", { name: "Let the agent email Priya Shah" }).click();
  await expect(reply.getByLabel("Up to, each time")).toHaveCount(0);
  await reply.getByLabel("At most").fill("3");
  await reply.getByRole("button", { name: "Confirm and allow" }).click();
  await expect(alone(page).getByRole("listitem")).toContainText("Email Priya Shah0 of 3 times used · last 30 days");
});

test("the focus hold says why it ran alone, and Undo takes it off the agenda", async ({ page }) => {
  await page.goto("/");
  const hold = receipts(page).filter({ hasText: "Held 4 to 5 PM for focus time" });
  await expect(hold).toContainText("Nobody approved this. It is private and can be undone.");
  await expect(page.locator(".agenda")).toContainText("Focus time");
  await hold.getByRole("button", { name: "Undo Held 4 to 5 PM for focus time" }).click();
  await expect(hold.getByRole("status")).toHaveText("Nobody approved this, and you undid it.");
  await expect(hold.getByRole("button", { name: /^Undone/u })).toBeDisabled();
  await expect(page.locator(".agenda")).not.toContainText("Focus time");
  await expect(page.getByRole("heading", { name: "Done today 0" })).toBeVisible();
});

test("a private event runs on one Enter and can be undone, while a trade always waits for a decision", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Ask the agent" });
  await box.fill("block tomorrow 2 to 3 pm for deep work");
  const event = page.getByRole("region", { name: "Create an event" });
  await expect(event.getByRole("button", { name: "Create an event" })).toBeVisible();
  await expect(event.getByRole("button", { name: "Review" })).toHaveCount(0);
  await box.press("Enter");
  await event.getByRole("button", { name: "Undo Create an event" }).click();
  await expect(event).toContainText("Undone.");
  await expect(receipts(page).filter({ hasText: "Create an event" })).toContainText("Undone · calendar_create_event");

  await box.fill("buy $100 of Apple on Robinhood");
  const trade = page.getByRole("region", { name: "Trade stocks" });
  await expect(trade.getByRole("button", { name: "Review" })).toBeVisible();
  await box.press("Enter");
  await expect(trade.getByRole("button", { name: "Simulate order" })).toBeEnabled();
  await expect(receipts(page).filter({ hasText: "Trade stocks" })).toHaveCount(0);
});
