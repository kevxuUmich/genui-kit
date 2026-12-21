import { expect, test } from "./fixtures";

test("the calculator evaluates typed expressions and keypad input before saving a result", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Sidebar" }).getByRole("button", { name: "Calculator" }).click();
  const card = page.getByRole("region", { name: "Calculator" });
  const result = card.getByLabel("Result", { exact: true });
  await expect(result).toHaveText("44.1");
  await card.getByRole("button", { name: "Review" }).click();
  const save = card.getByRole("button", { name: "Save result" });
  await card.getByLabel("Expression").fill("1 / 0");
  await expect(save).toBeDisabled();
  for (const name of ["Clear", "8", "Multiply", "7"]) await card.getByRole("button", { name, exact: true }).click();
  await expect(result).toHaveText("56");
  await save.click();
  await expect(page.locator("#done")).toContainText("Result: 56");
});

test("Venmo opens from mobile navigation and requires a positive amount", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 840 });
  await page.goto("/#chat");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: /Send money.*Venmo/u }).click();
  const card = page.getByRole("region", { name: "Send money" });
  await expect(card.getByLabel("Recipient")).toHaveValue("Alex");
  await expect(card.getByLabel("Payment note")).toHaveValue("dinner");
  const pay = card.getByRole("button", { name: "Simulate payment" });
  await expect(pay).toHaveCount(0);
  await card.getByRole("button", { name: "Review" }).click();
  const amount = card.getByLabel("Amount in dollars");
  await amount.fill("0");
  await expect(pay).toBeDisabled();
  await amount.fill("14.25");
  await card.getByLabel("Recipient").fill("Maya");
  await pay.click();
  const thread = page.getByRole("list", { name: "Thread" });
  await expect(thread).toContainText("Maya");
  await expect(thread).toContainText("14.25");
  await expect(thread).toContainText("simulated payment");
});

test("Robinhood changes in the preview panel update the order in the chat", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#chat");
  await page.getByRole("button", { name: "Search actions" }).click();
  await page.getByRole("searchbox").fill("Robinhood");
  await page.getByRole("button", { name: /buy.*Apple/u }).click();
  const card = page.getByRole("region", { name: "Trade stocks" });
  await expect(card.locator("output")).toHaveText("0.5");
  await card.getByRole("button", { name: "Review" }).click();
  const panel = page.getByRole("complementary", { name: "Preview" });
  await panel.getByRole("button", { name: "Sell" }).click();
  await panel.getByRole("combobox", { name: "Stock" }).selectOption("TSLA");
  await panel.getByRole("combobox", { name: "Order in" }).selectOption("shares");
  const confirm = card.getByRole("button", { name: "Simulate order" });
  await expect(confirm).toBeDisabled();
  await panel.getByLabel("Shares", { exact: true }).fill("2");
  await expect(card.locator("output")).toHaveText("$497.00");
  await confirm.click();
  const thread = page.getByRole("list", { name: "Thread" });
  await expect(thread).toContainText("Sell");
  await expect(thread).toContainText("TSLA");
  await expect(thread).toContainText("simulated order");
});
