import type { Locator, Page } from "@playwright/test";
import recordings from "../src/recordings/recordings.json" with { type: "json" };
import { expect, test } from "./fixtures";
import { watchDrawn } from "./harness-page";

const CHAT = "email dana the q3 deck and say I'll walk through it friday";
const HOME = "tell the team standup moved to 10:30";

test.use({ scenes: "playing" });

const SHADOWS_OFF = "*, *::before, *::after { box-shadow: none !important; }";

test.beforeEach("Linux WebKit paints shadows in software, so disable them to keep intermediate states visible", async ({ page, browserName }) => {
  if (browserName !== "webkit" || process.platform !== "linux") return;
  await page.addInitScript((css) => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = css;
      document.head.append(style);
    });
  }, SHADOWS_OFF);
});

const chatOf = (page: Page) => page.getByRole("region", { name: "A chat assistant" });
const homeOf = (page: Page) => page.getByRole("region", { name: "An agent home" });
const chatBox = (page: Page) => page.locator("#chat textarea[aria-label='Message the assistant']");
const homeBox = (page: Page) => page.locator("#home textarea[aria-label='Ask the agent']");
const LAPTOP = { width: 1440, height: 900 };

async function typing(box: Locator, text: string): Promise<string> {
  const value = await box.inputValue();
  expect(text.startsWith(value)).toBe(true);
  return value;
}

async function holds(box: Locator, text: string): Promise<string> {
  const value = await typing(box, text);
  await box.page().waitForTimeout(1500);
  await expect(box).toHaveValue(value);
  return value;
}

type Watched = { sceneEnded?: boolean };

async function watchEnding(page: Page, app: string): Promise<void> {
  await page.evaluate((selector) => {
    const watched = window as unknown as Watched;
    watched.sceneEnded = false;
    new MutationObserver((records) => {
      if (records.some(({ target }) => target instanceof Element && target.matches(selector) && target.hasAttribute("data-ending"))) watched.sceneEnded = true;
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-ending"] });
  }, app);
}

async function fadesOut(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as unknown as Watched).sceneEnded === true, undefined, { timeout: 8000 });
}

test("a scene plays only while its view and the browser tab are visible", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const box = chatBox(page);
  await expect(box).toBeHidden();
  await page.waitForTimeout(2500);
  await expect(box).toHaveValue("");
  await page.getByRole("link", { name: "Chat Assistant" }).click();
  await expect(box).toHaveValue(/^email d/u, { timeout: 8000 });
  await page.getByRole("link", { name: "Agent Home" }).click();
  await expect(box).toBeHidden();
  await page.waitForTimeout(300);
  const held = await holds(box, CHAT);
  expect(held.length).toBeLessThan(CHAT.length);
  await page.getByRole("link", { name: "Chat Assistant" }).click();
  await expect(box).not.toHaveValue(held, { timeout: 4000 });
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(300);
  const hidden = await holds(box, CHAT);
  expect(hidden.length).toBeLessThan(CHAT.length);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(box).not.toHaveValue(hidden, { timeout: 4000 });
});

test("chat moves from email through the quick actions and updates each preview", async ({ page }) => {
  test.slow();
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/genui")) requests.push(request.url());
  });
  await page.setViewportSize(LAPTOP);
  await page.goto("/#chat");
  const chat = chatOf(page);
  await expect(chat.locator(".dock")).toBeInViewport({ ratio: 1 });
  await watchEnding(page, ".app.chat");
  await expect(chat.locator(".pill[data-ghost]")).toContainText("Send an email", { timeout: 6000 });
  const mail = chat.getByRole("region", { name: "Send an email" });
  await expect(mail).toBeVisible({ timeout: 6000 });
  await expect(chat.getByRole("complementary", { name: "Preview" }).getByRole("group", { name: "Send an email" })).toBeVisible({ timeout: 12_000 });
  await expect(mail.getByRole("button", { name: /Dana Ortiz/u })).toBeVisible();
  await expect(mail.getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck");
  await expect(chat.getByRole("list", { name: "Thread" })).toContainText("Dana Lee", { timeout: 12_000 });
  await fadesOut(page);
  await expect(chat.locator(".app[data-again]")).toHaveCount(1);
  await expect(chat.getByRole("list", { name: "Thread" })).toHaveCount(0);
  const active = page.locator('.desktop-nav button[aria-current="step"]');
  const preview = chat.getByRole("complementary", { name: "Preview" });
  const thread = chat.getByRole("list", { name: "Thread" });
  await expect(active).toContainText("Calculator");
  await expect(preview.getByLabel("Result")).toHaveText("44.1");
  await expect(preview.getByLabel("Result")).toHaveText("289.1");
  await expect(thread).toContainText("Calculation saved");
  await expect(active).toContainText("Venmo");
  await expect(preview.getByLabel("Payment note")).toHaveValue("dinner");
  await expect(preview.getByLabel("Payment note")).toHaveValue("Friday dinner");
  await expect(thread).toContainText("simulated payment");
  await expect(active).toContainText("Robinhood");
  await expect(preview.getByRole("textbox", { name: "Amount ($)" })).toHaveValue("100");
  await expect(preview.getByRole("textbox", { name: "Shares" })).toHaveValue("0.5");
  await expect(thread).toContainText("Robinhood · simulated order");
  const drawn = await watchDrawn(page, "#chat .frame[data-size=card] .amz");
  await expect(active).toContainText("Amazon");
  await expect(preview.getByRole("radio", { checked: true })).toHaveAccessibleName(/^Crew socks, 6 pairs/u);
  await expect(preview.getByLabel("Quantity")).toHaveValue("2");
  await expect(thread).toContainText("Amazon · simulated order");
  const views = await drawn();
  expect(views.filter(({ text }) => text.includes("No match"))).toEqual([]);
  const usual = views.slice(views.findIndex(({ text }) => text.includes("Crew socks"))).filter(({ locked }) => !locked);
  expect(usual.filter(({ text }) => !text.includes("Crew socks") || text.includes("Rating"))).toEqual([]);
  const answered = usual.slice(usual.findIndex(({ text }) => text.includes("Bought")));
  expect(answered.length).toBeGreaterThan(" of socks from Amazon".length);
  expect(answered.filter(({ text }) => !text.includes("Bought"))).toEqual([]);
  expect(new Set(answered.map(({ height }) => height)).size).toBe(1);
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("genui:corrections")))).toEqual([]);
});

test("home approves the move, posts the message and rotates to Calculator", async ({ page }) => {
  test.slow();
  await page.setViewportSize(LAPTOP);
  await page.goto("/");
  const home = homeOf(page);
  await expect(home.locator(".composer")).toBeInViewport({ ratio: 1 });
  await watchEnding(page, ".app.home");
  const done = home.getByRole("list", { name: "Done today" });
  await expect(home.getByRole("article", { name: "Move Standup to 10:30" })).toHaveCount(0, { timeout: 8000 });
  await expect(done).toContainText("Move Standup to 10:30");
  await expect(home.getByRole("region", { name: "Post a message" })).toBeVisible({ timeout: 12_000 });
  await expect(done).toContainText(recordings.answers["tell the team standup moved to 10:30"].texts.message, { timeout: 12_000 });
  await fadesOut(page);
  await expect(home.locator(".app[data-again]")).toHaveCount(1);
  await expect(done).toHaveCount(0);
  await expect(home.getByRole("article", { name: "Move Standup to 10:30" })).toBeVisible();
  await expect(homeBox(page)).toHaveValue("calculate 18% of 245");
  await expect(home.getByRole("region", { name: "Calculator" }).getByLabel("Result")).toHaveText("289.1");
  await expect(done).toContainText("Calculation saved");
});

test("the pause control holds both scenes and plays them again, and a reload keeps the choice", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await page.goto("/");
  const toChat = () => page.getByRole("link", { name: "Chat Assistant" }).click();
  await expect(homeOf(page).locator(".composer")).toBeInViewport({ ratio: 1 });
  await expect(homeBox(page)).toHaveValue(/^t/u, { timeout: 12_000 });
  await toChat();
  await expect(chatBox(page)).toHaveValue(/^e/u, { timeout: 8000 });
  await page.getByRole("button", { name: "Pause the scenes" }).click();
  await page.waitForTimeout(300);
  const chat = await holds(chatBox(page), CHAT);
  const home = await holds(homeBox(page), HOME);
  expect(chat.length).toBeLessThan(CHAT.length);
  expect(home.length).toBeLessThan(HOME.length);
  await page.getByRole("button", { name: "Play the scenes" }).click();
  await expect(chatBox(page)).not.toHaveValue(chat, { timeout: 4000 });
  await page.getByRole("link", { name: "Agent Home" }).click();
  await expect(homeBox(page)).not.toHaveValue(home, { timeout: 4000 });
  await page.getByRole("button", { name: "Pause the scenes" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Play the scenes" })).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(chatBox(page)).toHaveValue("");
  await expect(homeOf(page).getByRole("article", { name: "Move Standup to 10:30" })).toBeVisible();
});

test("a click into a composer stops its scene, and what the visitor types drives the card", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const box = chatBox(page);
  await page.getByRole("link", { name: "Chat Assistant" }).click();
  await expect(box).toHaveValue(/^email d/u, { timeout: 8000 });
  await box.click();
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await page.waitForTimeout(1500);
  await expect(box).toHaveValue("");
  await box.pressSequentially("lunch with sam friday at noon");
  await expect(chatOf(page).getByRole("region", { name: "Create an event" })).toBeVisible();
});

test("a suggestion stops its scene and drives the card", async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await page.goto("/");
  const home = homeOf(page);
  await expect(home.locator(".composer")).toBeInViewport({ ratio: 1 });
  await expect(homeBox(page)).toHaveValue(/^t/u, { timeout: 8000 });
  await home.getByRole("button", { name: "Examples" }).click();
  await home.getByRole("button", { name: "out dec 21 through jan 1" }).click();
  await expect(homeBox(page)).toHaveValue("out dec 21 through jan 1");
  await page.waitForTimeout(1500);
  await expect(homeBox(page)).toHaveValue("out dec 21 through jan 1");
  await expect(home.getByRole("region", { name: "Request time off" })).toBeVisible();
});

test.describe("under reduced motion", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 1440, height: 1000 } });

  test("each scene is one still frame, its card filled and ready to confirm, and typing still works", async ({ page }) => {
    await page.goto("/#chat");
    const chat = chatOf(page);
    const home = homeOf(page);
    await expect(chatBox(page)).toHaveValue(CHAT);
    const mail = chat.getByRole("region", { name: "Send an email" });
    await expect(mail.getByRole("button", { name: "Send an email", exact: true })).toBeEnabled();
    await expect(mail).toContainText("Dana Lee");
    await expect(mail.getByRole("button", { name: /Dana Ortiz/u })).toHaveCount(0);
    await page.getByRole("link", { name: "Agent Home" }).click();
    await expect(homeBox(page)).toHaveValue(HOME);
    await expect(home.getByRole("region", { name: "Post a message" }).getByRole("button", { name: "Post a message", exact: true })).toBeEnabled();
    await expect(home.getByRole("article", { name: "Move Standup to 10:30" })).toHaveCount(0);
    await expect(home.getByRole("list", { name: "Done today" })).toContainText("Move Standup to 10:30");
    await expect(page.getByRole("button", { name: /the scenes/u })).toHaveCount(0);
    await page.getByRole("link", { name: "Chat Assistant" }).click();
    await chatBox(page).click();
    await expect(chatBox(page)).toHaveValue("");
    await chatBox(page).pressSequentially("lunch with sam friday at noon");
    await expect(chat.getByRole("region", { name: "Create an event" })).toBeVisible();
  });
});

test("the pace page is served in dev only, and never built", async ({ page }) => {
  expect((await page.request.get("/pace.html")).status()).toBe(404);
});
