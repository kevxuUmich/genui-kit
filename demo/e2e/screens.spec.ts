import type { Page } from "@playwright/test";
import recordings from "../src/recordings/recordings.json" with { type: "json" };
import { TENTATIVE_TEXT } from "../src/screens/phrases";
import { expect, test } from "./fixtures";

const SUGGESTION = "email nora the q3 deck";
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

test("generated text reveals in place, while focusing or reducing motion shows the full draft", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#chat");
  await page.evaluate(() => {
    document.addEventListener("animationstart", (event) => {
      if (event.target instanceof HTMLTextAreaElement && event.animationName === "reveal-value") {
        event.target.dataset.revealed = "true";
      }
    });
  });
  await opened(page);
  const body = card(page).getByLabel("Message body");
  const preview = panelCard(page).getByLabel("Message body");
  await expect(body).toHaveValue(/Hi Nora/u);
  await expect(body).toHaveAttribute("data-revealed", "true");
  await expect(preview).toHaveAttribute("data-revealed", "true");
  await body.focus();
  await expect(body).toHaveCSS("mask-image", "none");
  await body.fill("Edited draft");
  await body.blur();
  await expect(body).toHaveCSS("animation-name", "none");
  await expect(preview).toHaveValue("Edited draft");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(preview).toHaveCSS("mask-image", "none");
  await expect(card(page).locator(".mail-row").first()).toHaveCSS("transition-delay", "0s");
});

for (const [width, height] of [[1440, 800], [320, 568]] as const) {
  for (const screen of ["home", "chat"]) {
    test(`drafts float over the ${screen} content at ${String(width)}px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(screen === "home" ? "/" : "/#chat");
      const region = screen === "home" ? home(page) : chat(page);
      const box = screen === "home" ? region.getByRole("textbox", { name: "Ask the agent" }) : composer(page);
      const draft = region.locator('.frame[data-size="card"]');
      const layout = () => region.locator(".composer, .feed, .reply").evaluateAll((nodes) =>
        nodes.map((node) => {
          const { x, y, width } = node.getBoundingClientRect();
          return [x, y, width];
        }));
      await expect(box).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await region.locator(".app").evaluate(async (node) => {
        await Promise.all(node.closest(".view")?.getAnimations().map((animation) => animation.finished) ?? []);
      });
      const before = await layout();
      await box.fill(SUGGESTION);
      await expect(draft.getByRole("button", { name: "Review", exact: true })).toBeVisible();
      expect(await layout()).toEqual(before);
      await box.press("Enter");
      await expect(draft.getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck");
      expect(await layout()).toEqual(before);
      const footer = draft.locator(".frame-foot");
      await expect(footer).toBeInViewport({ ratio: 1 });
      if (width === 320) {
        const content = draft.locator(".frame-content");
        await draft.getByRole("button", { name: /^Nora Lee/u }).scrollIntoViewIfNeeded();
        expect(await content.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
        await expect(footer).toBeInViewport({ ratio: 1 });
      }
      await box.press("Escape");
      await expect(draft).toHaveCount(0);
      expect(await layout()).toEqual(before);
    });
  }
}

for (const width of [1440, 390]) {
  test(`at ${String(width)}px the chat suggests above its composer, where the card opens, and the composer stays put`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/#chat");
    await page.locator(".view:not([hidden])").evaluate(async (view) => { await Promise.all(view.getAnimations().map(({ finished }) => finished)); });
    const box = chat(page).getByRole("textbox", { name: "Message the assistant" });
    const edges = (selector: string) => chat(page).locator(selector).evaluate((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return { top: Math.round(top), bottom: Math.round(bottom) };
    });
    const composer = await edges(".composer");
    expect((await edges(".pv-note")).top - composer.bottom).toBe(8);

    await box.fill(TENTATIVE_TEXT);
    await expect(chat(page).locator(".gk-row")).toBeVisible();
    await expect.poll(async () => composer.top - (await edges(".gk-row")).bottom).toBe(12);
    expect(await edges(".composer")).toEqual(composer);

    await box.fill("email nora the q3 deck");
    await expect(card(page)).toBeVisible();
    await expect(chat(page).locator(".gk-row")).toHaveCount(0);
    await expect.poll(async () => composer.top - (await edges('.frame[data-size="card"]')).bottom).toBe(12);
    expect(await edges(".composer")).toEqual(composer);
  });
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
    await card(page).getByRole("button", { name: /^Nora Lee/u }).click();
    await composer(page).press("Enter");
    await expect(panelCard(page)).toHaveCount(0);
    await expect(thread(page).getByRole("listitem").last()).toContainText("Send an email");
  });

  test("a meeting shows the upcoming week while typing and keeps hand edits through a new fill", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-20T15:00:00Z"));
    await page.goto("/#chat");
    const box = composer(page);
    const title = card(page).getByLabel("Title", { exact: true });
    await box.fill("schedule a meeting");
    await expect(title).toHaveValue("Meeting");
    await expect(card(page).getByText("Suggested time")).toBeVisible();
    await expect(card(page).getByRole("group", { name: "Day" }).getByRole("button", { pressed: true })).toHaveText("Mon 21");
    await expect(panel(page).locator(".ev-week-day")).toHaveCount(7);
    await expect(panel(page)).toContainText("9 – 10 AM");
    await expect(card(page).getByRole("button", { name: "Create an event", exact: true })).toBeVisible();
    await box.fill("schedule a meeting with Sam");
    await expect(title).toHaveValue("Meeting with Sam");
    await expect(panel(page)).toContainText("11 AM – 12 PM");
    await expect(card(page)).toContainText("Sam Rivera");
    await expect(card(page).getByRole("button", { name: "Review", exact: true })).toBeVisible();
    await title.fill("Hiring sync");
    await box.fill("schedule a meeting with Sam tomorrow at 3");
    await expect(panel(page)).toContainText("3 – 4 PM");
    await expect(card(page).getByText("Suggested time")).toHaveCount(0);
    await box.press("Enter");
    await expect(card(page).getByRole("button", { name: "Create an event", exact: true })).toBeEnabled();
    await expect(panel(page).getByLabel("Title", { exact: true })).toHaveValue("Hiring sync");
    await expect(thread(page)).toHaveCount(0);
  });

  test("the panel stays put while the person types an email", async ({ page }) => {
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
  await expect(feed.getByRole("article")).toHaveCount(3);
  await expect(move).toContainText("Was 10:00 – 10:15. Stopped because it notifies Maya Chen and Priya Shah.");
  await expect(reply).toContainText("Stopped because it reaches Priya Shah.");

  await move.getByRole("button", { name: "Confirm" }).click();
  await expect(move).toHaveCount(0);
  await expect(feed.getByRole("article")).toHaveCount(2);
  await expect(done).toContainText("Moved Standup to 10:30You approved this.");

  await reply.getByLabel("Message body", { exact: true }).fill("Thanks, Priya. The checklist comes Wednesday.");
  await reply.getByRole("button", { name: "Confirm" }).click();
  await expect(reply).toHaveCount(0);
  const sent = done.getByRole("listitem").filter({ hasText: "Replied to Priya Shah" });
  await expect(sent).toContainText("You changed the message and approved it.");
});

test("the agent home's composer fills its card under it and runs it", async ({ page }) => {
  await page.goto("/");
  const ask = home(page).getByRole("textbox", { name: "Ask the agent" });
  await ask.fill("tell the team standup moved to 10:30");
  const posted = home(page).locator('.frame[data-size="card"]');
  await expect(posted).toBeVisible();
  await ask.press("Enter");
  await expect(posted.getByLabel("Message #team", { exact: true })).toHaveValue(recordings.answers["tell the team standup moved to 10:30"].texts.message);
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
