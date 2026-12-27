import { expect, test } from "./fixtures";
import { watchDrawn } from "./harness-page";

test("the calculator evaluates typed expressions and keypad input before saving a result", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Sidebar" }).getByRole("button", { name: "Calculator" }).click();
  const card = page.getByRole("region", { name: "Calculator" });
  const result = card.getByLabel("Result", { exact: true });
  await expect(result).toHaveText("44.1");
  const save = card.getByRole("button", { name: "Save result" });
  await expect(save).toBeEnabled();
  await card.getByLabel("Expression").fill("1 / 0");
  await card.getByRole("button", { name: "Review", exact: true }).click();
  await expect(card).toContainText("Still to fill: Result");
  await expect(save).toBeDisabled();
  await expect(page.locator("#done")).not.toContainText("Calculation saved");
  for (const name of ["Clear", "8", "Multiply", "7"]) await card.getByRole("button", { name, exact: true }).click();
  await expect(result).toHaveText("56");
  await save.click();
  await expect(page.locator("#done")).toContainText("Result: 56");
});

for (const [hash, name] of [["", "Ask the agent"], ["#chat", "Message the assistant"]] as const) {
  test(`in "${name}" a number suggests the calculator, a math sign opens it, and Enter saves the answer`, async ({ page }) => {
    await page.goto(`/${hash}`);
    const screen = page.locator(hash === "" ? "#home" : "#chat");
    const box = screen.getByRole("textbox", { name });
    const card = screen.getByRole("region", { name: "Calculator" });
    const result = card.getByLabel("Result", { exact: true });
    await box.pressSequentially("245");
    await expect(screen.locator(".pill[data-ghost]")).toContainText("Calculator");
    await expect(card).toHaveCount(0);
    await box.pressSequentially(" *");
    await expect(result).toHaveText("245");
    await expect(card).not.toContainText("Check the expression");
    await expect(card.getByRole("button", { name: "Save result" })).toHaveCount(0);
    await box.pressSequentially(" 3");
    await expect(result).toHaveText("735");
    await box.press("Enter");
    await expect(screen).toContainText("Expression: 245 * 3 · Result: 735");
    await box.fill("245 people for lunch");
    await expect(card).toHaveCount(0);
  });
}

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
  await card.getByRole("button", { name: "Review", exact: true }).click();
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

test("rewriting a Robinhood request as an Amazon purchase swaps the card, and an unrelated purchase shows none", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Ask the agent" });
  const trade = page.getByRole("region", { name: "Trade stocks" });
  const order = page.getByRole("region", { name: "Buy a product" });
  await page.getByRole("navigation", { name: "Sidebar" }).getByRole("button", { name: /Trade stocks/u }).click();
  await expect(trade.getByLabel("Amount ($)")).toHaveValue("100");
  await box.fill("order two phone chargers from amazon");
  await expect(order.getByRole("radio")).toHaveCount(3);
  await expect(order.getByLabel("Quantity")).toHaveValue("2");
  await expect(trade).toHaveCount(0);
  await box.fill("buy a pair of socks");
  await expect(order).toHaveCount(0);
  await expect(trade).toHaveCount(0);
});

test("Amazon opens on the usual product, which is approved at a glance and requires a whole quantity", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Sidebar" }).getByRole("button", { name: /Buy a product.*Amazon/u }).click();
  const card = page.getByRole("region", { name: "Buy a product" });
  await expect(card).toContainText("Crew socks, 6 pairs");
  await expect(card).toContainText("Bought");
  await expect(card.getByLabel("Item")).toHaveCount(0);
  await card.getByRole("button", { name: "Review", exact: true }).click();
  const confirm = card.getByRole("button", { name: "Simulate order" });
  await card.getByLabel("Quantity").fill("1.5");
  await expect(card).toContainText("Enter a whole number from 1 to 999.");
  await expect(confirm).toBeDisabled();
  await card.getByLabel("Quantity").fill("3");
  await expect(card).toContainText("Total $50.97");
  await confirm.click();
  await expect(page.locator("#done")).toContainText("Product: Crew socks, 6 pairs");
  await expect(page.locator("#done")).toContainText("Quantity: 3");
  await expect(page.locator("#done")).toContainText("Amazon · simulated order");
});

test("a count of batteries is ordered in packs, and asking for more of something finds the usual", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Ask the agent" });
  const card = page.getByRole("region", { name: "Buy a product" });
  await box.fill("order 12 AA batteries from amazon");
  await expect(card).toContainText("Alkaline AA batteries, 24 pack");
  await expect(card.getByLabel("Quantity")).toHaveValue("1");
  await expect(card).toContainText("Total $13.49");
  await box.fill("order more socks from amazon");
  await expect(card).toContainText("Crew socks, 6 pairs");
  await expect(card.getByRole("button", { name: "Compare 2 alternatives" })).toBeVisible();
  const drawn = await watchDrawn(page, ".amz");
  await box.press("ControlOrMeta+A");
  await box.pressSequentially("order d");
  await expect(card.filter({ hasText: "Crew socks" })).toHaveCount(0);
  expect((await drawn()).filter(({ text }) => text.includes("Rating"))).toEqual([]);
  await box.fill("order different socks from amazon");
  await expect(card.getByRole("radio")).toHaveCount(3);
  await expect(card.getByRole("radio").first()).toHaveAccessibleName(/^Crew socks.*Your usual/u);
  await expect(card.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("typing in Item key by key keeps the options and the height of the card", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("region", { name: "Buy a product" });
  await page.getByRole("textbox", { name: "Ask the agent" }).fill("buy a pair of socks from amazon");
  await card.getByRole("button", { name: "Compare 2 alternatives" }).click();
  const item = card.getByLabel("Item");
  await item.fill("pair of sock");
  await expect(card.getByRole("radio").first()).toBeEnabled();
  const drawn = await watchDrawn(page, ".amz");
  await item.pressSequentially("s again");
  await expect(card.getByRole("radio").first()).toBeEnabled();
  await expect(card.getByRole("radio")).toHaveCount(3);
  const views = await drawn();
  expect(new Set(views.map(({ height }) => height)).size).toBe(1);
  expect(views.filter(({ text }) => /No options yet|No match/u.test(text) || !text.includes("Crew socks"))).toEqual([]);
});

test("a pick left over from an earlier message shows beside the options for the new one", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Ask the agent" });
  const card = page.getByRole("region", { name: "Buy a product" });
  await box.fill("buy a pair of socks from amazon");
  await card.getByRole("button", { name: "Compare 2 alternatives" }).click();
  await card.getByRole("radio", { name: /^Ankle socks/u }).check();
  await card.getByRole("button", { name: "Hide alternatives" }).click();
  await expect(card.getByRole("radio")).toHaveCount(0);
  await box.fill("order two phone chargers from amazon");
  await expect(card.getByRole("radio")).toHaveCount(3);
  const drawn = await watchDrawn(page, ".amz");
  await box.pressSequentially(" please");
  await expect(card.getByLabel("Item")).toHaveValue("phone chargers");
  await expect(card.getByRole("radio", { checked: true })).toHaveAccessibleName(/^Ankle socks/u);
  await expect(card.getByRole("radio", { name: /phone charger/u })).toHaveCount(2);
  await expect(card.getByRole("button", { name: /alternative/u })).toHaveCount(0);
  await expect(card).toContainText("Total $25.98");
  expect(new Set((await drawn()).map(({ height }) => height)).size).toBe(1);
});

test("a new Amazon request needs a pick, and an item with no match cannot be ordered", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Ask the agent" });
  const card = page.getByRole("region", { name: "Buy a product" });
  await box.fill("get a desk lamp from amazon");
  await expect(card.getByRole("radio")).toHaveCount(3);
  await expect(card.getByRole("radio", { checked: true })).toHaveCount(0);
  await card.getByRole("button", { name: "Review", exact: true }).click();
  const confirm = card.getByRole("button", { name: "Simulate order" });
  await expect(confirm).toBeDisabled();
  await card.getByRole("radio", { name: /^LED desk lamp/ }).check();
  await card.getByLabel("Quantity").fill("2");
  await expect(card).toContainText("$39.98");
  await expect(confirm).toBeEnabled();
  await card.getByLabel("Item").fill("kayak");
  await expect(card).toContainText("No match for");
  await expect(confirm).toBeDisabled();
});

test("the usual Amazon product stays on the card while an edited message is read again", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Ask the agent" });
  const card = page.getByRole("region", { name: "Buy a product" });
  await box.fill("buy a pair of socks from amazon");
  await expect(card.getByRole("button", { name: "Compare 2 alternatives" })).toBeVisible();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  const height = (await card.boundingBox())?.height ?? 0;
  await box.pressSequentially(" please");
  await expect(card).toContainText("Crew socks, 6 pairs");
  await expect(card.getByLabel("Item")).toHaveCount(0);
  expect((await card.boundingBox())?.height).toBeCloseTo(height, 0);
});

test("Robinhood changes in the preview panel update the order in the chat", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#chat");
  await page.getByRole("button", { name: "Search actions" }).click();
  await page.getByRole("searchbox").fill("Robinhood");
  await page.getByRole("button", { name: /buy.*Apple/u }).click();
  const card = page.getByRole("region", { name: "Trade stocks" });
  await expect(card.locator("output")).toHaveText("0.5");
  await card.getByRole("button", { name: "Review", exact: true }).click();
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
