import { expect, test, type Page } from "@playwright/test";
import { fieldsAfter, tabTo } from "./harness-page";

const amazon = {
  byPointer: async (page: Page) => {
    await page.getByRole("button", { name: "Compare 2 alternatives" }).click();
    await page.locator(".amz").getByText("Ankle socks, 6 pairs").click();
  },
  byKeyboard: async (page: Page) => {
    await tabTo(page, "button", "Compare 2 alternatives");
    await page.keyboard.press("Enter");
    await tabTo(page, "radio", /^Crew socks/u);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
  },
};

test("amazon: the usual is ready to approve, and Compare opens three options without moving focus", async ({ page }) => {
  await page.goto("/harness.html?card=amazon");
  const card = page.locator(".amz");
  await expect(card).toContainText("Crew socks, 6 pairs");
  await expect(card).toContainText("Black cotton");
  await expect(card.locator(".amz-facts > *")).toHaveText(["Bought Oct 3", "$16.99, up $1.00", "Arrives Friday"]);
  await expect(card.getByRole("radio")).toHaveCount(0);
  await tabTo(page, "button", "Compare 2 alternatives");
  await page.keyboard.press("Enter");
  await expect(card.getByRole("group", { name: "Product" }).getByRole("radio")).toHaveCount(3);
  await expect(card.getByRole("radio", { checked: true })).toHaveAccessibleName("Crew socks, 6 pairs, Black cotton, $16.99, rated 4.6, arrives Friday, Your usual, Fastest");
  await expect(card.getByRole("button", { name: "Hide alternatives" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card.getByRole("radio")).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Compare 2 alternatives" })).toBeFocused();
});

test("amazon: the keyboard and the pointer pick the same option", async ({ page }) => {
  const byPointer = await fieldsAfter(page, "amazon", amazon.byPointer);
  expect(byPointer).toMatchObject({ item: "pair of socks", product: { id: "ankle-socks" }, quantity: "1" });
  await expect(page.locator("[aria-live=polite]")).toHaveText("Total $12.99");
  expect(await fieldsAfter(page, "amazon", amazon.byKeyboard)).toEqual(byPointer);
  await expect(page.getByRole("radio", { checked: true })).toHaveCSS("outline-style", "solid");
});

test("amazon: the panel starts on the comparison", async ({ page }) => {
  await page.goto("/harness.html?card=amazon&size=panel");
  await expect(page.locator(".amz").getByRole("radio")).toHaveCount(3);
  await expect(page.locator(".amz").getByRole("button")).toHaveCount(0);
});

test("amazon: tomorrow is lower case in an option's name and starts its column with a capital", async ({ page }) => {
  await page.goto("/harness.html?card=amazon&size=panel");
  await page.evaluate(() => {
    window.harness.fill({ product: { id: "crew-socks", label: "Crew socks, 6 pairs", detail: "Black cotton", price: 16.99, rating: 4.6, arrives: "2026-12-17" } });
  });
  await expect(page.getByRole("radio", { name: /arrives tomorrow/u })).toBeChecked();
  await expect(page.locator(".amz-option").first().locator("> span").last()).toHaveText("Tomorrow");
});

test("amazon: with nothing selected the options are open, and the first pick leaves them open", async ({ page }) => {
  await page.goto("/harness.html?card=amazon");
  const radios = page.locator(".amz").getByRole("radio");
  await page.evaluate(() => { window.harness.fill({ product: null }); });
  await expect(radios).toHaveCount(3);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Simulate order" })).toBeDisabled();
  await radios.nth(1).focus();
  await page.keyboard.press("Space");
  await expect(radios.nth(1)).toBeChecked();
  await expect(radios).toHaveCount(3);
  await expect(radios.nth(1)).toBeFocused();
  await expect(page.getByRole("button", { name: "Simulate order" })).toBeEnabled();
});

const lamp = { id: "led-lamp", label: "LED desk lamp", detail: "Three brightness levels", price: 19.99, rating: 4.2, arrives: "2026-12-18" };
const lamps = { item: "desk lamp", today: "2026-12-16", usual: null, products: [lamp, { ...lamp, id: "wood-lamp", label: "Wood desk lamp" }] };
const heightOf = async (page: Page) => (await page.locator(".amz").boundingBox())?.height ?? 0;

test("amazon: while a rewritten message is looked up, the card keeps the product, its facts and its height", async ({ page }) => {
  await page.goto("/harness.html?card=amazon");
  const card = page.locator(".amz");
  const compare = card.getByRole("button", { name: "Compare 2 alternatives" });
  await expect(compare).toBeVisible();
  const height = await heightOf(page);
  await page.evaluate(() => { window.harness.fill({ item: "socks from ama" }); });
  await expect(page.getByTestId("fields")).toContainText("socks from ama");
  await expect(card.locator(".amz-facts > *")).toHaveText(["Bought Oct 3", "$16.99, up $1.00", "Arrives Friday"]);
  await expect(card).toContainText("Total $16.99");
  await expect(compare).toBeVisible();
  expect(await heightOf(page)).toBe(height);
});

test("amazon: a product the answer does not list opens the comparison, which stays open while the next item is looked up", async ({ page }) => {
  await page.goto("/harness.html?card=amazon");
  const card = page.locator(".amz");
  await page.evaluate((context) => { window.harness.fill({ item: "desk lamp" }); window.harness.answer(context); }, lamps);
  await expect(card.getByRole("radio")).toHaveCount(3);
  await expect(card.getByRole("radio", { checked: true })).toHaveAccessibleName(/^Crew socks/u);
  await expect(card).toContainText("Total $16.99");
  await expect(card.getByRole("button")).toHaveCount(0);
  const height = await heightOf(page);
  await page.evaluate(() => { window.harness.fill({ item: "desk lamps" }); });
  await expect(card.getByLabel("Item")).toHaveValue("desk lamps");
  await expect(card.getByRole("radio")).toHaveCount(3);
  await expect(card.getByRole("button")).toHaveCount(0);
  expect(await heightOf(page)).toBe(height);
  await card.getByLabel("Item").fill("desk lamp");
  await card.getByRole("radio", { name: /^LED desk lamp/u }).check();
  await expect(card.getByRole("button", { name: "Hide alternatives" })).toBeVisible();
});

test("amazon: a new product for a new item waits for the answer before the comparison can open by itself", async ({ page }) => {
  await page.goto("/harness.html?card=amazon");
  const card = page.locator(".amz");
  await page.evaluate((product) => { window.harness.fill({ item: "desk lamp", product }); }, lamp);
  await expect(card).toContainText("LED desk lamp");
  await expect(card.getByRole("radio")).toHaveCount(0);
  await page.evaluate((context) => { window.harness.answer(context); }, lamps);
  await expect(card.getByRole("button", { name: "Compare 1 alternative" })).toBeVisible();
  await expect(card.getByRole("radio")).toHaveCount(0);
});

test("amazon: editing the item clears the product and holds the last options, disabled, until the new ones land", async ({ page }) => {
  await page.goto("/harness.html?card=amazon&size=panel");
  const card = page.locator(".amz");
  const item = card.getByLabel("Item");
  const option = card.getByRole("radio").first();
  await expect(option).toBeEnabled();
  const height = await heightOf(page);
  await item.fill("desk lam");
  await expect(card.getByRole("radio")).toHaveCount(3);
  await expect(card.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(option).toBeDisabled();
  await expect(card).not.toContainText("No options yet.");
  await expect(item).toBeFocused();
  await expect(page.locator("[aria-live=polite]")).toHaveText("Product cleared. Choose one to continue.");
  expect(await heightOf(page)).toBe(height);
  await item.fill("desk lamp");
  await page.evaluate((context) => { window.harness.answer(context); }, lamps);
  await expect(option).toBeEnabled();
  await expect(card.getByRole("radio", { name: /desk lamp/u })).toHaveCount(2);
  await expect(item).toBeFocused();
});

test("amazon: options held while their answer is pending look the same as live ones", async ({ page }) => {
  await page.goto("/harness.html?card=amazon&size=panel");
  const card = page.locator(".amz");
  const option = card.getByRole("radio").first();
  await card.getByLabel("Item").fill("pair of socks!");
  await expect(option).toBeDisabled();
  const held = await card.locator(".amz-options").screenshot({ animations: "disabled" });
  await card.getByLabel("Item").fill("pair of socks");
  await expect(option).toBeEnabled();
  expect((await card.locator(".amz-options").screenshot({ animations: "disabled" })).equals(held)).toBe(true);
});

test("amazon: the no-match line names the item that was answered, in a status that takes no space while empty", async ({ page }) => {
  await page.goto("/harness.html?card=amazon&size=panel");
  const card = page.locator(".amz");
  const item = card.getByLabel("Item");
  const status = card.getByRole("status");
  await expect(status).toHaveCount(1);
  await expect(status).toBeEmpty();
  const gap = await card.evaluate((root) => {
    const [above, below] = [".amz-comparison", ".amz-order"].map((name) => root.querySelector(name)?.getBoundingClientRect());
    return (below?.top ?? 0) - (above?.bottom ?? 0);
  });
  expect(gap).toBe(12);
  await item.fill("kayak");
  await page.evaluate(() => { window.harness.answer({ item: "kayak", today: "2026-12-16", usual: null, products: [] }); });
  await expect(status).toHaveText("No match for “kayak”. Try another item.");
  await expect(card.getByRole("radio")).toHaveCount(0);
  await item.pressSequentially("s for two");
  await expect(item).toHaveValue("kayaks for two");
  await expect(status).toHaveText("No match for “kayak”. Try another item.");
});

test("amazon: a blank item has nothing to look up, so it shows no options, held or not", async ({ page }) => {
  await page.goto("/harness.html?card=amazon");
  const card = page.locator(".amz");
  await page.evaluate(() => { window.harness.fill({ item: "", product: null }); });
  await expect(card.getByLabel("Item")).toHaveValue("");
  await expect(card.getByRole("radio")).toHaveCount(0);
  await expect(card.getByRole("status")).toBeEmpty();
});

test("amazon: only an item that was never answered has no options yet", async ({ page }) => {
  await page.goto("/harness.html?card=amazon&size=panel");
  const card = page.locator(".amz");
  await page.evaluate(() => { window.harness.answer(null); });
  await expect(card.getByRole("radio")).toHaveCount(1);
  await expect(card).not.toContainText("No options yet.");
  await card.getByLabel("Item").fill("desk lamp");
  await expect(card.getByRole("radio")).toHaveCount(0);
  await expect(card.getByRole("status")).toHaveText("No options yet.");
  await card.getByLabel("Item").fill("");
  await expect(card.getByRole("status")).toBeEmpty();
});

test("amazon: a space or Enter at the end of the item keeps the product", async ({ page }) => {
  await page.goto("/harness.html?card=amazon&size=panel");
  const card = page.locator(".amz");
  const item = card.getByLabel("Item");
  await item.focus();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await expect(item).toHaveValue("pair of socks  ");
  await expect(card.getByRole("radio", { checked: true })).toHaveAccessibleName(/^Crew socks/u);
  await expect(card.getByRole("radio").first()).toBeEnabled();
  await expect(page.locator("[aria-live=polite]")).toBeEmpty();
  await page.keyboard.type("x");
  await expect(card.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("amazon: facts that wrap start in line with the product name, with their separator cut off", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/harness.html?card=amazon");
  const facts = page.locator(".amz-facts");
  const { name, lines } = await facts.evaluate((list) => {
    const startOf = (node: Element | null) => {
      const range = document.createRange();
      range.selectNodeContents(node ?? list);
      return range.getBoundingClientRect();
    };
    const starts = new Map<number, number>();
    for (const { top, left } of Array.from(list.children, startOf)) if (!starts.has(top)) starts.set(top, left);
    return { name: startOf(document.querySelector(".amz-product strong")).left, lines: [...starts.values()] };
  });
  expect(lines).toHaveLength(2);
  for (const left of lines) expect(left).toBeCloseTo(name, 0);
  await expect(facts).toHaveCSS("clip-path", /^inset\(0px 0px 0px 11\.2px\)$/u);
});

for (const size of ["card", "panel"] as const) {
  test(`amazon at ${size} size: a product that cannot be read is named until another is chosen`, async ({ page }) => {
    await page.goto(`/harness.html?card=amazon&mode=approve&state=unreadable&size=${size}`);
    const card = page.locator(".amz");
    const problem = card.getByText("“crew-socks” could not be read as a product. Choose one before ordering.");
    await expect(problem).toBeVisible();
    await expect(card.getByRole("radio")).toHaveCount(3);
    await expect(card.getByRole("radio", { checked: true })).toHaveCount(0);
    await card.getByRole("radio", { name: /^Wool hiking socks/u }).check();
    await expect(problem).toHaveCount(0);
    await expect(card).toContainText("Total $27.99");
  });
}

test("amazon: a fill that brings the usual leaves the person in the Item box, with what they typed", async ({ page }) => {
  await page.goto("/harness.html?card=amazon");
  const card = page.locator(".amz");
  const item = card.getByLabel("Item");
  const usual = (await page.getByTestId("fields").textContent()) ?? "";
  const land = () => page.evaluate((fields) => { window.harness.fill(JSON.parse(fields) as Record<string, unknown>); }, usual);
  await page.evaluate(() => { window.harness.fill({ product: null }); });
  await item.focus();
  await land();
  await expect(card.getByRole("radio", { checked: true })).toHaveAccessibleName(/^Crew socks/u);
  await expect(item).toBeFocused();
  await item.pressSequentially("thick ");
  await land();
  await expect(item).toHaveValue("thick pair of socks");
  await expect(item).toBeFocused();
  expect(await item.evaluate((box: HTMLTextAreaElement) => box.selectionStart)).toBe("thick ".length);
});

test("amazon: record mode shows the product that was ordered, with nothing to edit", async ({ page }) => {
  await page.goto("/harness.html?card=amazon&mode=record&size=panel");
  const card = page.locator(".amz");
  await expect(card).toContainText("Crew socks, 6 pairs");
  await expect(card.getByLabel("Quantity")).toHaveAttribute("readonly", "");
  await expect(card.getByRole("radio")).toHaveCount(0);
  await expect(card.getByRole("button")).toHaveCount(0);
  await expect(card.locator(":is(input, textarea):not([readonly])")).toHaveCount(0);
});

test("amazon: record mode names a product it cannot read, not the item that was asked for", async ({ page }) => {
  await page.goto("/harness.html?card=amazon&mode=record&state=unreadable");
  const card = page.locator(".amz");
  await expect(card).toContainText("crew-socks");
  await expect(card).not.toContainText("pair of socks");
  await expect(card.locator(":is(input, textarea):not([readonly])")).toHaveCount(0);
});
