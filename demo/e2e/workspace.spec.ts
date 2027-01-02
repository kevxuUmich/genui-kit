import type { Locator } from "@playwright/test";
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

for (const width of [1440, 1728]) {
  test(`the greeting lines up with its column at ${String(width)}px, sidebar open or collapsed`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    const left = (selector: string) => page.locator(`#home ${selector}`).evaluate((element) => element.getBoundingClientRect().left);
    const drift = async () => Math.abs(await left(".hm > h2") - await left(".hm .composer"));
    await expect.poll(drift).toBeLessThan(1);
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(page.getByRole("navigation", { name: "Sidebar" })).toBeHidden();
    await expect.poll(drift).toBeLessThan(1);
  });
}

test("sidebar dropdowns and scene controls keep their horizontal padding", async ({ page }) => {
  await page.goto("/");
  const check = async (count: number) => {
    const controls = page.locator("summary:visible, .toolbar .pause");
    await expect(controls).toHaveCount(count);
    for (const control of await controls.all()) {
      await expect(control).toHaveCSS("padding-inline-start", "8px");
      await expect(control).toHaveCSS("padding-inline-end", "8px");
    }
  };
  await check(5);
  await page.getByRole("button", { name: "Play the scenes" }).click();
  await expect(page.getByRole("button", { name: "Pause the scenes" })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await check(3);
});

test("switching views keeps the open editor and a quick action targets only the visible composer", async ({ page }) => {
  await page.goto("/#chat");
  const sidebar = page.getByRole("navigation", { name: "Sidebar" });
  await sidebar.getByRole("button", { name: "Send an email" }).click();
  const box = page.getByRole("textbox", { name: "Message the assistant" });
  await expect(box).toBeFocused();
  await expect(page.getByRole("button", { name: "Review", exact: true })).toBeVisible();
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
  await page.getByRole("button", { name: "Review", exact: true }).click();
  const draft = page.getByRole("region", { name: "Send an email" });
  const subject = draft.getByLabel("Subject", { exact: true });
  await expect(subject).toHaveValue("Q3 deck");
  await subject.fill("Edited subject");
  await draft.getByRole("button", { name: "Dismiss" }).click();
  await sidebar.getByRole("button", { name: "Post a message" }).click();
  const message = page.getByRole("region", { name: "Post a message" });
  await message.getByRole("button", { name: "Review", exact: true }).click();
  await expect(message.getByLabel("Message #team")).toHaveValue(/standup/iu);
  await mail.click();
  await expect(subject).toHaveValue("Edited subject");
  await expect(draft.getByRole("button", { name: "Review", exact: true })).toBeVisible();
});

test("switching to #demo keeps the draft and records the selected channel", async ({ page }) => {
  await page.goto("/#chat");
  await page.getByRole("navigation", { name: "Sidebar" }).getByRole("button", { name: "Post a message" }).click();
  const card = page.getByRole("region", { name: "Post a message" });
  await card.getByRole("button", { name: "Review", exact: true }).click();
  await card.getByLabel("Message #team").fill("The walkthrough is ready.");
  await card.getByRole("combobox", { name: "Channel" }).selectOption("demo");
  const panel = page.getByRole("complementary", { name: "Preview" });
  await expect(panel.getByLabel("Message #demo")).toHaveValue("The walkthrough is ready.");
  await expect(panel).toContainText("6 members");
  await expect(panel).toContainText("sandbox");
  const portraits = await panel.locator("[data-portrait]").evaluateAll((nodes) =>
    nodes.map((node) => getComputedStyle(node, "::after").backgroundImage));
  expect(new Set(portraits).size).toBe(3);
  expect(portraits).not.toContain("none");
  await card.getByRole("button", { name: "Post a message", exact: true }).click();
  await expect(page.locator(".rec:visible")).toContainText("Channel: #demo");
});

function decodedPhoto(locator: Locator): Promise<string> {
  return locator.evaluate(async (img) => {
    if (!(img instanceof HTMLImageElement)) throw new Error("Missing portrait image");
    await img.decode();
    return img.src;
  });
}

test("short payment names match the distinct photos shown in chat", async ({ page }) => {
  await page.goto("/#chat");
  const sidebar = page.getByRole("navigation", { name: "Sidebar" });
  await sidebar.getByRole("button", { name: "Post a message" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  const authors = page.locator(".pv .msg-post:not(.msg-new) [data-portrait]");
  await expect(authors).toHaveCount(3);
  const images = await authors.evaluateAll((nodes) => nodes.map((el) => getComputedStyle(el, "::after").backgroundImage));
  await sidebar.getByRole("button", { name: "Send money" }).click();
  const recipient = page.locator(".slot").getByLabel("Recipient");
  await expect(recipient).toHaveValue("Alex");
  const avatar = page.locator(".slot .venmo-to img");
  const photos = [await decodedPhoto(avatar)];
  for (const [i, name] of ["Maya", "@sam.rivera", "Priya"].entries()) {
    await recipient.fill(name);
    const src = await decodedPhoto(avatar);
    expect(images[i]).toContain(src);
    photos.push(src);
  }
  expect(new Set(photos).size).toBe(4);
});

test("a demo profile and appearance persist locally and sign out returns to guest", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const surface = page.locator(".dc .frame").first();
  const lightShadow = await surface.evaluate((node) => getComputedStyle(node).boxShadow);
  const account = page.getByRole("button", { name: "Guest Sign in Settings" });
  await expect(page.locator(".rail-bottom:visible button")).toHaveCount(2);
  const guest = await decodedPhoto(account.locator("img"));
  await account.click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByLabel("Display name").fill("Avery Chen");
  await settings.getByRole("button", { name: "Sign in" }).click();
  const photo = await decodedPhoto(settings.locator("img"));
  expect(photo).not.toBe(guest);
  await settings.getByLabel("Appearance").selectOption("Dark");
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Good (morning|afternoon|evening), Avery$/u })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(surface).not.toHaveCSS("box-shadow", lightShadow);
  const signedIn = page.getByRole("button", { name: "Avery Chen Demo Settings" });
  await expect(signedIn.locator("img")).toHaveJSProperty("src", photo);
  await page.getByRole("navigation", { name: "Sidebar" }).getByRole("button", { name: "Post a message" }).click();
  const you = page.locator('.slot [data-portrait="You"]:visible');
  await expect(you).toBeVisible();
  expect(await you.evaluate((el) => getComputedStyle(el, "::after").backgroundImage)).toContain(photo);
  await signedIn.click();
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

test("the composer, messages and drafts use 14px while labels and controls stay compact", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).toHaveCSS("font-size", "13px");
  await expect(page.getByRole("textbox", { name: "Ask the agent" })).toHaveCSS("font-size", "14px");
  const mail = page.getByRole("article", { name: "Reply to Priya Shah" });
  await expect(mail.getByLabel("Subject", { exact: true })).toHaveCSS("font-size", "14px");
  await expect(mail.getByLabel("Message body")).toHaveCSS("font-size", "14px");
  await expect(mail.getByText("Subject", { exact: true })).toHaveCSS("font-size", "13px");
  await expect(mail.getByRole("button", { name: "Confirm" })).toHaveCSS("font-size", "13px");
  await page.getByRole("link", { name: "Chat Assistant" }).click();
  await expect(page.getByRole("textbox", { name: "Message the assistant" })).toHaveCSS("font-size", "14px");
  await expect(page.locator(".chat .ub p")).toHaveCSS("font-size", "14px");
  await expect(page.locator(".chat .reply")).toHaveCSS("font-size", "14px");
  expect((await page.locator(".chat .composer").boundingBox())?.height).toBeLessThanOrEqual(48);
});

test("the workspace scrolls under a clear progressive blur", async ({ page }) => {
  await page.goto("/");
  const toolbar = page.getByRole("banner");
  await page.getByRole("link", { name: "Needs a decision" }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const layers = await toolbar.evaluate((node) => {
      const styles = [getComputedStyle(node), getComputedStyle(node, "::before"), getComputedStyle(node.querySelector(".blur") ?? node), getComputedStyle(node, "::after")];
      return styles.map((style) => [style.backgroundColor, style.backgroundImage, style.backdropFilter, style.maskImage, style.bottom] as const);
    });
    expect(new Set(layers.slice(1).map((layer) => layer[3])).size).toBe(3);
    for (const [color, image] of layers) {
      expect(color).toBe("rgba(0, 0, 0, 0)");
      expect(image).toBe("none");
    }
    for (const [, , blur, mask, bottom] of layers.slice(1)) {
      expect(Number.parseFloat(bottom), "Keep each blur layer inside the toolbar").toBeGreaterThanOrEqual(0);
      expect(blur).toContain("blur(");
      expect(mask).toContain("linear-gradient");
    }
  }
});

test("a long chat preview keeps the actions above the reply box", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/#chat");
  const reply = page.getByRole("textbox", { name: "Message the assistant" });
  await reply.fill("email nora the q3 deck");
  await expect(page.getByRole("button", { name: "Review", exact: true })).toBeVisible();
  await reply.press("Enter");
  const card = page.getByRole("region", { name: "Send an email" });
  await expect(card.getByRole("button", { name: /Nora Lee/u })).toBeVisible();
  await expect(card.getByRole("button", { name: "Dismiss" })).toBeInViewport({ ratio: 1 });
});

test("activity shows local calendar days and counts on hover and with the keyboard", async ({ page }) => {
  await page.clock.setFixedTime(await page.evaluate(() => new Date(2026, 11, 20, 12).getTime()));
  await page.goto("/");
  const grid = page.locator(".activity");
  const days = grid.locator("i");
  const tooltip = page.getByRole("tooltip");
  await expect(days).toHaveCount(25 * 7 + 1);
  await days.first().hover();
  await expect(tooltip).toHaveText("Sun, Jun 28, 2026 · 0 tasks completed");
  await days.nth(2).hover();
  await expect(tooltip).toHaveText("Tue, Jun 30, 2026 · 1 task completed");
  await days.nth(6).hover();
  await expect(tooltip).toHaveText("Sat, Jul 4, 2026 · 0 tasks completed");
  await days.last().hover();
  await expect(tooltip).toHaveText("Sun, Dec 20, 2026 · 1 task completed");
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();
  await grid.focus();
  await grid.press("ArrowLeft");
  await expect(tooltip).toHaveText("Sun, Dec 13, 2026 · 0 tasks completed");
  await grid.press("Escape");
  await expect(tooltip).toBeHidden();
});

test("the agenda follows the approved time and task search opens the selected prompt", async ({ page }) => {
  await page.goto("/");
  const days = page.locator(".activity i");
  await expect(days).toHaveCount(25 * 7 + 1 + await page.evaluate(() => new Date().getDay()));
  await expect(days.last()).toHaveAttribute("data-level", "1");
  await page.getByRole("button", { name: "Move Standup to 10:30" }).click();
  const move = page.getByRole("article", { name: "Move Standup to 10:30" });
  await expect(move).toBeFocused();
  await move.getByRole("button", { name: "Confirm" }).click();
  await expect(page.locator(".agenda")).toContainText("10:30");
  await expect(page.getByRole("complementary", { name: "Agent details" })).toContainText("2 tasks done");
  await expect(days.last()).toHaveAttribute("data-level", "2");
  await days.last().hover();
  await expect(page.getByRole("tooltip")).toContainText("2 tasks completed");
  await page.getByRole("button", { name: "Search actions" }).click();
  const search = page.getByRole("searchbox", { name: "Search actions" });
  await search.fill("calendar");
  await page.getByRole("button", { name: "lunch with sam friday at noon" }).click();
  await expect(search).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Ask the agent" })).toHaveValue("lunch with sam friday at noon");
});

test("the docs open in their own tab from the sidebar and from the drawer", async ({ page }) => {
  await page.goto("/");
  const docs = page.getByRole("link", { name: "Docs" });
  const opensDocs = async () => {
    await expect(docs).toBeInViewport({ ratio: 1 });
    await expect(docs).toHaveAttribute("href", "https://genuikit.dev");
    await expect(docs).toHaveAttribute("target", "_blank");
  };
  await opensDocs();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(docs).toBeHidden();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await opensDocs();
});
