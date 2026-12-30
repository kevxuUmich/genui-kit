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
  await order(page).getByRole("button", { name: "Let the agent reorder these" }).click();
  await order(page).getByRole("button", { name: "Confirm and allow" }).click();
  await expect(order(page)).toHaveCount(0);
  await expect(alone(page).getByRole("heading")).toBeFocused();
  await expect(alone(page).getByRole("status")).toHaveText("The agent can now reorder Crew socks, 6 pairs without asking you.");
  const limit = alone(page).getByRole("listitem");
  await expect(limit).toContainText("Up to $20 each");
  await expect(limit).toContainText("$0 of $60 used · 0 of 10 times · last 30 days");
  await expect(receipts(page).last()).toContainText("Reordered Crew socks, 6 pairsYou approved this.$16.99");

  for (const used of ["$16.99", "$33.98", "$50.97"]) {
    await next(page).click();
    await expect(receipts(page).last()).toContainText(`Done without asking you, within your limit: ${used} of $60 used.`);
    await expect(limit).toContainText(`${used} of $60 used`);
  }
  await expect(order(page)).toHaveCount(0);

  await next(page).click();
  await expect(order(page)).toContainText("Stopped because it would pass your $60 limit.");
  await expect(alone(page).getByRole("status")).toHaveText("Stopped because it would pass your $60 limit. It needs your decision.");
  await expect(receipts(page).filter({ hasText: "Done without asking you, within your limit" })).toHaveCount(3);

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
  await expect(receipts(page).filter({ hasText: "Done without asking you, within your limit" })).toHaveCount(3);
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

test("a reply with no message cannot be confirmed or allowed until one is written", async ({ page }) => {
  await page.goto("/");
  const reply = feed(page).getByRole("article", { name: "Reply to Priya Shah" });
  const message = reply.getByLabel("Message body", { exact: true });
  const confirm = reply.getByRole("button", { name: "Confirm", exact: true });
  await message.fill("  ");
  await expect(reply).toContainText("Stopped because it needs Message.");
  await expect(confirm).toBeDisabled();
  await expect(reply.getByRole("button", { name: "Ask agent" })).toBeEnabled();
  await reply.getByRole("button", { name: "Let the agent email Priya Shah" }).click();
  const allow = reply.getByRole("button", { name: "Confirm and allow" });
  await expect(allow).toBeDisabled();
  await message.fill("Thanks, Priya.");
  await expect(allow).toBeEnabled();
  await reply.getByRole("button", { name: "Cancel" }).click();
  await confirm.click();
  await expect(reply).toHaveCount(0);
});

test("the focus hold says why it ran alone, and Undo takes it off the agenda", async ({ page }) => {
  await page.goto("/");
  const hold = receipts(page).filter({ hasText: "Held 4 to 5 PM for focus time" });
  await expect(hold).toContainText("Done without asking you, because it only affects you.");
  await expect(page.locator(".agenda")).toContainText("Focus time");
  await hold.getByRole("button", { name: "Undo Held 4 to 5 PM for focus time" }).click();
  await expect(hold.getByRole("status")).toHaveText("Removed from your calendar.");
  await expect(hold.getByRole("button", { name: /^Undone/u })).toBeDisabled();
  await expect(page.locator(".agenda")).not.toContainText("Focus time");
  await expect(page.getByRole("heading", { name: "Done today 0" })).toBeVisible();
});

test("the rule for acting alone waits behind an info icon, by mouse and by keyboard", async ({ page }) => {
  await page.goto("/");
  const why = alone(page).getByRole("button", { name: "When your agent acts alone" });
  const tip = alone(page).getByRole("tooltip");
  await expect(tip).toBeHidden();
  await why.hover();
  await expect(tip).toHaveText("Your agent acts alone when something only affects you and you can undo it. It asks you about everything else, unless you set a limit.");
  await page.mouse.move(0, 0);
  await expect(tip).toBeHidden();
  await alone(page).getByRole("heading").focus();
  await tabTo(page, "button", "When your agent acts alone");
  await expect(tip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
});

test("a private event runs on one Enter and can be undone, while a trade always waits for a decision", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Ask the agent" });
  await box.fill("block tomorrow 2 to 3 pm for deep work");
  const event = page.getByRole("region", { name: "Create an event" });
  await expect(event.getByRole("button", { name: "Create an event" })).toBeVisible();
  await expect(event.getByRole("button", { name: "Review", exact: true })).toHaveCount(0);
  await box.press("Enter");
  await event.getByRole("button", { name: "Undo Create an event" }).click();
  await expect(event).toContainText("Undone.");
  await expect(receipts(page).filter({ hasText: "Create an event" })).toContainText("Undone");

  await box.fill("buy $100 of Apple on Robinhood");
  const trade = page.getByRole("region", { name: "Trade stocks" });
  await expect(trade.getByRole("button", { name: "Review", exact: true })).toBeVisible();
  await box.press("Enter");
  await expect(trade.getByRole("button", { name: "Simulate order" })).toBeEnabled();
  await expect(receipts(page).filter({ hasText: "Trade stocks" })).toHaveCount(0);
});
