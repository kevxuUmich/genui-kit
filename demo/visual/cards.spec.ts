import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { examples, nameOf, views } from "./cases";
import { render, renderView, suggestions } from "./matrix";

const client = join(import.meta.dirname, "../dist/client");
const assets = new Map(readdirSync(client, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => {
    const file = join(entry.parentPath, entry.name);
    return [file.slice(client.length), file];
  }));

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T15:00:00Z"));
  await page.addInitScript(() => { sessionStorage.setItem("genui-kit.scenes", "paused"); });
  await page.route("**/*", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/genui") return route.fulfill({ status: 429, json: { error: "cap" } });
    const file = assets.get(pathname === "/" ? "/index.html" : pathname);
    return file ? route.fulfill({ path: file }) : route.abort();
  });
});

for (const example of examples) {
  const name = nameOf(example);
  test(name, async ({ page }) => {
    const frame = await render(page, example);
    await expect(frame).toHaveScreenshot(`${name}.png`);
  });
}

for (const name of views) {
  test(`view ${name}`, async ({ page }) => {
    await expect(await renderView(page, name)).toHaveScreenshot(`view-${name}.png`);
  });
}

test("mail attachment preview", async ({ page }) => {
  const frame = await render(page, { card: "mail", size: "card", mode: "compose" });
  await frame.getByRole("button", { name: "Preview Q3 deck.pdf" }).click();
  await expect(page.getByRole("dialog", { name: "Q3 deck.pdf" })).toHaveScreenshot("mail-attachment.png");
});

test("input, ghost and choice in the chat composer", async ({ page }) => {
  const { chat, box } = await suggestions(page);
  const app = chat.locator(".app");
  await expect(app).toHaveScreenshot("chat-input.png");
  await box.fill("email nora");
  await expect(chat.getByRole("status", { name: "Action suggestion" })).toContainText("Send an email. Tab takes it.");
  await expect(app).toHaveScreenshot("chat-ghost.png");
  await box.fill("tell nora");
  await expect(chat.getByRole("group", { name: "Which did you mean?" }).getByRole("button")).toHaveCount(2);
  await expect(app).toHaveScreenshot("chat-choose.png");
});

test("the tool preview and the committed and open mail card", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const approval = page.getByRole("article", { name: "Reply to Priya Shah" });
  await expect(approval).toContainText("as you@company.example");
  await expect(approval).toHaveScreenshot("tool-preview.png");
  await page.getByRole("link", { name: "Chat Assistant" }).click();
  const chat = page.getByRole("region", { name: "A chat assistant" });
  const box = chat.getByRole("textbox", { name: "Message the assistant" });
  await box.fill("email nora the q3 deck");
  await expect(chat.getByRole("button", { name: "Review", exact: true })).toBeVisible();
  const card = chat.getByRole("region", { name: "Send an email" });
  await expect(card.getByRole("button", { name: /Nora Lee/u })).toBeVisible();
  await expect(card.getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck");
  await expect(chat.locator(".app")).toHaveScreenshot("chat-committed.png");
  await box.press("Enter");
  await expect(card.getByRole("button", { name: "Send an email" })).toBeDisabled();
  await expect(chat.locator(".app")).toHaveScreenshot("chat-open.png");
});

test("workspace navigation, account and settings", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.getByRole("article", { name: "Move Standup to 10:30" })).toBeVisible();
  await expect(page).toHaveScreenshot("workspace-home.png");
  const menu = page.getByRole("button", { name: "Open navigation" });
  if (await menu.isVisible()) {
    await menu.click();
    await expect(page).toHaveScreenshot("workspace-drawer.png");
  }
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page).toHaveScreenshot("workspace-settings.png");
});
