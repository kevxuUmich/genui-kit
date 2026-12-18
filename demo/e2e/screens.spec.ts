import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const SUGGESTION = "email dana the q3 deck";
const chat = (page: Page) => page.getByRole("region", { name: "A chat assistant" });
const home = (page: Page) => page.getByRole("region", { name: "An agent home" });
const composer = (page: Page) => chat(page).getByRole("textbox", { name: "Message the assistant" });
const card = (page: Page) => chat(page).locator('.frame[data-size="card"]');
const panel = (page: Page) => chat(page).getByRole("complementary", { name: "Preview" });
const panelCard = (page: Page) => panel(page).locator(".frame");
const thread = (page: Page) => chat(page).getByRole("list", { name: "Thread" });

async function shown(page: Page): Promise<void> {
  await composer(page).fill("");
  await composer(page).fill(SUGGESTION);
  await expect(card(page)).toBeVisible();
}

async function opened(page: Page): Promise<void> {
  await shown(page);
  await composer(page).press("Enter");
  await expect(panelCard(page)).toBeVisible();
}

test.describe("where the panel fits", () => {
  test.use({ viewport: { width: 1440, height: 1000 } });

  test("the panel takes the card on Enter and gives it back on confirm, send and dismiss", async ({ page }) => {
    await page.goto("/#chat");
    await expect(panel(page)).toBeVisible();
    await expect(panelCard(page)).toHaveCount(0);

    await shown(page);
    await expect(panelCard(page)).toHaveCount(0);
    await composer(page).press("Enter");
    await expect(panelCard(page).getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck");
    await expect(card(page).getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck");
    await composer(page).press("Escape");
    await expect(panelCard(page)).toHaveCount(0);

    await opened(page);
    await composer(page).press("ControlOrMeta+Enter");
    await expect(panelCard(page)).toHaveCount(0);

    await opened(page);
    await card(page).getByRole("button", { name: /^Dana Lee/u }).click();
    await composer(page).press("Enter");
    await expect(panelCard(page)).toHaveCount(0);
    await expect(thread(page).getByRole("listitem").last()).toContainText("Send an email");
  });

  test("the panel does not change while the person types", async ({ page }) => {
    await page.goto("/#chat");
    const before = await panel(page).innerHTML();
    await composer(page).pressSequentially(SUGGESTION, { delay: 60 });
    await expect(card(page)).toBeVisible();
    expect(await panel(page).innerHTML()).toBe(before);
  });

  test("an edit in the panel shows in the card, and one in the card shows in the panel", async ({ page }) => {
    await page.goto("/#chat");
    await opened(page);
    await panelCard(page).getByLabel("Subject", { exact: true }).fill("Q3 deck, final");
    await expect(card(page).getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck, final");
    await card(page).getByLabel("Subject", { exact: true }).fill("Q3 deck, v2");
    await expect(panelCard(page).getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck, v2");
  });
});

test("Esc dismisses, Mod+Enter sends with the action attached, and IME composition never opens a card", async ({ page }) => {
  await page.goto("/#chat");
  await shown(page);
  await composer(page).press("Escape");
  await expect(card(page)).toHaveCount(0);

  await shown(page);
  await composer(page).dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(card(page).getByRole("button", { name: /^Review/u })).toBeVisible();

  await composer(page).press("ControlOrMeta+Enter");
  const sent = thread(page).getByRole("listitem").last();
  await expect(sent).toContainText(SUGGESTION);
  await expect(sent).toContainText("Suggested: Send an email");
  await expect(composer(page)).toHaveValue("");
});

test("the feed: the moved meeting confirms and leaves, and the reply runs with the person's edit as a change", async ({ page }) => {
  await page.goto("/");
  const feed = home(page).getByRole("region", { name: /^Needs a decision/u });
  const move = feed.getByRole("article", { name: "Move Standup to 10:30" });
  const reply = feed.getByRole("article", { name: "Reply to Priya Shah" });
  const done = home(page).getByRole("list", { name: "Done today" });
  await expect(feed.getByRole("article")).toHaveCount(2);

  await move.getByRole("button", { name: "Confirm" }).click();
  await expect(move).toHaveCount(0);
  await expect(feed.getByRole("article")).toHaveCount(1);
  await expect(done).toContainText("Move Standup to 10:30");

  await reply.getByLabel("Message body", { exact: true }).fill("Thanks, Priya. The checklist comes Wednesday.");
  await reply.getByRole("button", { name: "Confirm" }).click();
  await expect(reply).toHaveCount(0);
  const sent = done.getByRole("listitem").filter({ hasText: "Reply to Priya Shah" });
  await expect(sent).toContainText("You changed the message.");
});

test("the agent home's composer fills its card under it and runs it", async ({ page }) => {
  await page.goto("/");
  const ask = home(page).getByRole("textbox", { name: "Ask the agent" });
  await ask.fill("tell the team standup moved to 10:30");
  const posted = home(page).locator('.frame[data-size="card"]');
  await expect(posted).toBeVisible();
  await ask.press("Enter");
  await expect(posted.getByLabel("Message #team", { exact: true })).toHaveValue("Heads up: standup has moved to 10:30.");
  await ask.press("Enter");
  await expect(home(page).getByRole("list", { name: "Done today" })).toContainText("Post a message");
});

test("below 1024px the card is alone and carries the editor", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto("/#chat");
  await expect(panel(page)).toBeHidden();
  await shown(page);
  await composer(page).press("Enter");
  const subject = card(page).getByLabel("Subject", { exact: true });
  await expect(subject).toHaveValue("Q3 deck");
  await subject.fill("Q3 deck, final");
  await expect(subject).toHaveValue("Q3 deck, final");
  await expect(chat(page).locator(".frame")).toHaveCount(1);
});

test("the decision line names what decided, and opens into the fill's steps", async ({ page }) => {
  await page.goto("/#chat");
  await shown(page);
  const line = chat(page).getByRole("button", { name: /^send_email · p 0\.93 · margin 0\.92 · sample, not yet recorded/u });
  await expect(line).toHaveAttribute("aria-expanded", "false");
  await composer(page).press("Enter");
  await expect(card(page).getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck");
  await line.click();
  await expect(line).toHaveAttribute("aria-expanded", "true");
  const steps = chat(page).getByRole("table", { name: "The fill's steps" });
  await expect(steps.getByRole("rowheader")).toHaveCount(5);
  expect((await steps.getByRole("rowheader").allTextContents()).sort()).toEqual(["entities", "lookup", "lookup", "parse", "texts"]);
});

for (const width of [390, 1440]) {
  test(`workspace navigation keeps both drafts at ${String(width)}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/");
    const ask = home(page).getByRole("textbox", { name: "Ask the agent" });
    await ask.fill("first draft");
    const assistant = page.getByRole("link", { name: "Chat Assistant" });
    await assistant.click();
    await expect(home(page)).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(chat(page).locator(".dock")).toBeInViewport({ ratio: 1 });
    await expect(assistant).toHaveAttribute("aria-current", "page");
    await expect(composer(page)).toBeInViewport({ ratio: 1 });
    await composer(page).fill("second draft");
    const agent = page.getByRole("link", { name: "Agent Home" });
    await agent.click();
    await expect(agent).toHaveAttribute("aria-current", "page");
    await expect(ask).toBeInViewport({ ratio: 1 });
    await expect(ask).toHaveValue("first draft");
    await expect(chat(page)).toBeHidden();
    await assistant.click();
    await expect(composer(page)).toHaveValue("second draft");
  });
}
