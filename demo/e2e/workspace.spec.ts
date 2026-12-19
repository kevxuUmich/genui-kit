import { expect, test } from "./fixtures";

test("the switch stays centered in the viewport and clear of the toolbar controls", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto("/");
  const details = page.getByRole("complementary", { name: "Agent details" });
  await expect(details).toHaveCSS("padding", "0px");
  await expect(details).toHaveCSS("margin", "0px");
  const toggle = page.getByRole("navigation", { name: "Workspace", exact: true });
  const check = async () => {
    await expect(page.locator(".toolbar")).toHaveCSS("padding-inline-start", "5px");
    await expect(page.locator(".toolbar")).toHaveCSS("padding-inline-end", "5px");
    const bounds = await toggle.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const next = node.nextElementSibling?.getBoundingClientRect();
      return { offset: Math.abs(rect.x + rect.width / 2 - innerWidth / 2), height: rect.height, gap: (next?.left ?? 0) - rect.right };
    });
    expect(bounds.offset).toBeLessThan(1);
    expect(bounds.height).toBeLessThanOrEqual(46);
    expect(bounds.gap).toBeGreaterThanOrEqual(0);
  };
  await check();
  await toggle.getByRole("link", { name: "Chat Assistant" }).click();
  await check();
  const title = page.locator(".toolbar .subtitle");
  await expect(title).toHaveCSS("margin-inline-start", "16px");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(title).toHaveCSS("margin-inline-start", "0px");
  await check();
  await page.setViewportSize({ width: 320, height: 740 });
  await check();
});

test("switching views keeps the open editor and a quick action targets only the visible composer", async ({ page }) => {
  await page.goto("/#chat");
  const sidebar = page.getByRole("navigation", { name: "Sidebar" });
  await sidebar.getByRole("button", { name: "Send an email" }).click();
  const box = page.getByRole("textbox", { name: "Message the assistant" });
  await expect(box).toBeFocused();
  await expect(page.getByRole("button", { name: "Review" })).toBeVisible();
  await box.press("Enter");
  const subject = page.getByRole("complementary", { name: "Preview" }).getByLabel("Subject", { exact: true });
  await expect(subject).toHaveValue("Q3 deck");
  await subject.fill("Revised deck");
  await sidebar.getByRole("link", { name: "Needs a decision" }).click();
  await expect(page.getByRole("region", { name: /Needs a decision/u })).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await sidebar.getByRole("button", { name: "Post a message" }).click();
  await expect(page.getByRole("textbox", { name: "Ask the agent" })).toHaveValue("tell the team standup moved to 10:30");
  await page.getByRole("link", { name: "Chat Assistant" }).click();
  await expect(subject).toHaveValue("Revised deck");
});

test("quick actions reopen dismissed previews and keep edits when switching tools", async ({ page }) => {
  await page.goto("/#chat");
  const sidebar = page.getByRole("navigation", { name: "Sidebar" });
  const mail = sidebar.getByRole("button", { name: "Send an email" });
  await mail.click();
  await page.getByRole("button", { name: "Review" }).click();
  const draft = page.getByRole("region", { name: "Send an email" });
  const subject = draft.getByLabel("Subject", { exact: true });
  await expect(subject).toHaveValue("Q3 deck");
  await subject.fill("Edited subject");
  await draft.getByRole("button", { name: "Dismiss" }).click();
  await sidebar.getByRole("button", { name: "Post a message" }).click();
  const message = page.getByRole("region", { name: "Post a message" });
  await message.getByRole("button", { name: "Review" }).click();
  await expect(message.getByLabel("Message #team")).toHaveValue(/standup/u);
  await mail.click();
  await expect(subject).toHaveValue("Edited subject");
  await expect(draft.getByRole("button", { name: "Review" })).toBeVisible();
});

test("a demo profile and appearance persist locally and sign out returns to guest", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Guest Sign in" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByLabel("Display name").fill("Avery Chen");
  await settings.getByRole("button", { name: "Sign in" }).click();
  await settings.getByLabel("Appearance").selectOption("Dark");
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Good (morning|afternoon|evening), Avery$/u })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.getByRole("button", { name: "Settings" }).click();
  await settings.getByRole("button", { name: "Sign out" }).click();
  await settings.getByRole("button", { name: "Close settings" }).click();
  await expect(page.getByRole("button", { name: "Guest Sign in" })).toBeVisible();
});

test("narrow navigation closes on selection and respects reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const open = page.getByRole("button", { name: "Open navigation" });
  await open.click();
  const drawer = page.getByRole("dialog", { name: "Workspace navigation" });
  await drawer.getByRole("button", { name: "Settings" }).click();
  await expect(drawer).toBeHidden();
  await page.keyboard.press("Escape");
  await open.click();
  await drawer.getByRole("link", { name: "Q3 review files" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.locator(".view:visible")).toHaveCSS("animation-name", "none");
  await expect(page.getByRole("textbox", { name: "Message the assistant" })).toBeVisible();
});

test("the workspace uses 13px text and scrolls under a clear progressive blur", async ({ page }) => {
  await page.goto("/");
  const toolbar = page.getByRole("banner");
  await expect(page.locator("body")).toHaveCSS("font-size", "13px");
  await expect(page.getByRole("textbox", { name: "Ask the agent" })).toHaveCSS("font-size", "13px");
  await page.getByRole("link", { name: "Needs a decision" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const layers = await toolbar.evaluate((node) => {
      const styles = [getComputedStyle(node), getComputedStyle(node, "::before"), getComputedStyle(node.querySelector(".blur") ?? node), getComputedStyle(node, "::after")];
      return styles.map((style) => [style.backgroundColor, style.backgroundImage, style.backdropFilter, style.maskImage]);
    });
    expect(new Set(layers.slice(1).map((layer) => layer[3])).size).toBe(3);
    for (const [color, image] of layers) {
      expect(color).toBe("rgba(0, 0, 0, 0)");
      expect(image).toBe("none");
    }
    for (const [, , blur, mask] of layers.slice(1)) {
      expect(blur).toContain("blur(");
      expect(mask).toContain("linear-gradient");
    }
  }
  await page.getByRole("link", { name: "Chat Assistant" }).click();
  const reply = page.getByRole("textbox", { name: "Message the assistant" });
  await expect(reply).toHaveCSS("font-size", "13px");
  expect((await page.locator(".chat .composer").boundingBox())?.height).toBeLessThanOrEqual(48);
});

test("a long chat preview keeps the actions above the reply box", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/#chat");
  const reply = page.getByRole("textbox", { name: "Message the assistant" });
  await reply.fill("email dana the q3 deck");
  await expect(page.getByRole("button", { name: "Review" })).toBeVisible();
  await reply.press("Enter");
  const card = page.getByRole("region", { name: "Send an email" });
  await expect(card.getByRole("button", { name: /Dana Lee/u })).toBeVisible();
  await expect(card.getByRole("button", { name: "Dismiss" })).toBeInViewport({ ratio: 1 });
});

test("the agenda follows the approved time and task search opens the selected prompt", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Move Standup to 10:30" }).click();
  const move = page.getByRole("article", { name: "Move Standup to 10:30" });
  await expect(move).toBeFocused();
  await move.getByRole("button", { name: "Confirm" }).click();
  await expect(page.locator(".agenda")).toContainText("10:30");
  await expect(page.getByRole("complementary", { name: "Agent details" })).toContainText("1 task done");
  await page.getByRole("button", { name: "Search actions" }).click();
  const search = page.getByRole("searchbox", { name: "Search actions" });
  await search.fill("calendar");
  await page.getByRole("button", { name: "lunch with sam friday at noon" }).click();
  await expect(search).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Ask the agent" })).toHaveValue("lunch with sam friday at noon");
});
