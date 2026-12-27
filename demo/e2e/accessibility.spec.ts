import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { examples, nameOf, profiles, views } from "../visual/cases";
import { render, renderView, suggestions } from "../visual/matrix";
import { expect, test } from "./fixtures";

async function accessible(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const finite = document.getAnimations().filter((animation) => animation.playState === "running" && Number.isFinite(animation.effect?.getComputedTiming().endTime));
    await Promise.allSettled(finite.map((animation) => animation.finished));
  });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const problems = violations.flatMap(({ id, helpUrl, nodes }) =>
    nodes.map(({ target, failureSummary }) => ({ id, target, failureSummary, helpUrl })));
  expect(problems).toEqual([]);
}

test.use({ reducedMotion: "reduce" });

test("the board can be read with a keyboard even after the issue is recorded", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/harness.html?card=issue&mode=record&size=panel");
  const board = page.getByRole("group", { name: "Issue board", exact: true });
  await page.getByRole("textbox", { name: "Description" }).focus();
  await page.keyboard.press("Tab");
  await expect(board).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => board.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
});

test("a long recipient stays removable inside a narrow mail card", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/harness.html?card=mail");
  await page.getByLabel("Subject", { exact: true }).waitFor();
  await page.evaluate(() => {
    window.harness.fill({ to: [{ id: "alex", label: "Alexandravonkensington".repeat(4), detail: "alex@example.com", value: "alex@example.com" }] });
  });
  const remove = page.getByRole("button", { name: /^Remove Alexandra/u });
  await expect(remove).toBeInViewport({ ratio: 1 });
  await remove.click();
  await expect(page.getByText("No one yet")).toBeVisible();
});

test("two unresolved people have distinct labels and can be picked independently", async ({ page }) => {
  await page.goto("/harness.html?card=mail&state=ambiguous");
  const nora = page.getByRole("group", { name: "To: which “Nora”?" });
  const sam = page.getByRole("group", { name: "To: which “Sam”?" });
  const send = page.getByRole("button", { name: "Send an email" });
  await expect(nora).toBeVisible();
  await expect(sam).toBeVisible();
  await nora.getByRole("button", { name: /Nora Lee/u }).click();
  await expect(nora).toHaveCount(0);
  await expect(send).toBeDisabled();
  await sam.getByRole("button", { name: /Sam Rivera/u }).click();
  await expect(send).toBeEnabled();
});

test.describe("WCAG A and AA", () => {
  for (const { name, use } of profiles) {
    test.describe(name, () => {
      test.use(use);
      for (const view of views) {
        test(`view ${view}`, async ({ page }) => {
          const card = await renderView(page, view);
          const overflow = await card.evaluate((element) => [document.documentElement, element, ...element.querySelectorAll("*:not(.vw-scroll, .vw-plot, .sr)")]
            .filter((node) => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1)
            .map((node) => [node.getAttribute("class") ?? node.tagName, node.clientWidth, node.scrollWidth]));
          expect(overflow).toEqual([]);
          for (const colorScheme of ["light", "dark"] as const) {
            await test.step(colorScheme, async () => {
              await page.emulateMedia({ colorScheme });
              await accessible(page);
            });
          }
        });
      }
      for (const example of examples) {
        test(nameOf(example), async ({ page }) => {
          const frame = await render(page, example);
          const overflow = await frame.evaluate((element) => [document.documentElement, element, ...element.querySelectorAll(".frame-body, .frame-body > *, .frame-head, .frame-pick, .frame-foot")]
            .filter((node) => node.scrollWidth > node.clientWidth + 1)
            .map((node) => [node.getAttribute("class") ?? node.tagName, node.clientWidth, node.scrollWidth]));
          expect(overflow).toEqual([]);
          for (const colorScheme of ["light", "dark"] as const) {
            await test.step(colorScheme, async () => {
              await page.emulateMedia({ colorScheme });
              await accessible(page);
            });
          }
        });
      }
    });
  }

  test("the ghost and the choice both announce what can be selected", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 320, height: 900 });
    const { chat, box } = await suggestions(page);
    await box.fill("email nora");
    await expect(chat.getByRole("status", { name: "Action suggestion" })).toContainText("Send an email. Tab takes it.");
    await accessible(page);
    await box.fill("tell nora");
    await expect(chat.getByRole("status", { name: "Action suggestion" })).toContainText("Send an email, or Post a message?");
    const choices = chat.getByRole("group", { name: "Which did you mean?" });
    await expect(choices.getByRole("button")).toHaveCount(2);
    const gap = await choices.evaluate((node) => {
      const composer = node.closest(".chat")?.querySelector(".composer");
      return (composer?.getBoundingClientRect().top ?? Infinity) - node.getBoundingClientRect().bottom;
    });
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(32);
    await accessible(page);
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`a limit from its form to its receipts in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "no-preference" });
      await page.setViewportSize({ width: 320, height: 900 });
      await page.goto("/");
      const order = page.getByRole("article", { name: "Reorder Crew socks, 6 pairs" });
      await order.getByRole("button", { name: "Let the agent reorder these" }).click();
      await order.getByLabel("Up to, in total").fill("5");
      await expect(order.getByRole("status").filter({ hasText: "The total has to be" })).toBeVisible();
      await expect(page.locator(".view:visible")).toHaveCSS("opacity", "1");
      await accessible(page);
      await order.getByLabel("Up to, in total").fill("60");
      await order.getByRole("button", { name: "Confirm and allow" }).click();
      await page.getByRole("button", { name: "Simulate the next reorder" }).click();
      await expect(page.locator("#done")).toContainText("$16.99 of $60 used");
      await page.locator("#done").getByRole("button", { name: "Undo Held 4 to 5 PM for focus time" }).click();
      await expect(page.locator("#done")).toContainText("Removed from your calendar.");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await accessible(page);
    });
  }

  test("the chat, the card and preview together, and the agent's approval feed", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/");
    const view = page.locator(".view:visible");
    const chat = page.getByRole("region", { name: "A chat assistant" });
    const box = chat.getByRole("textbox", { name: "Message the assistant" });
    await expect(page.getByRole("article", { name: "Reply to Priya Shah" })).toBeVisible();
    await expect(view).toHaveCSS("opacity", "1");
    await accessible(page);
    await page.getByRole("link", { name: "Chat Assistant" }).click();
    await box.fill("email nora the q3 deck");
    await expect(chat.getByRole("button", { name: "Review", exact: true })).toBeVisible();
    await expect(chat.getByRole("button", { name: /^Preview Q3 deck\.pdf/u })).toBeVisible();
    await expect(view).toHaveCSS("opacity", "1");
    await accessible(page);
    await box.press("Enter");
    const panel = chat.getByRole("complementary", { name: "Preview" });
    await expect(panel.getByRole("button", { name: /Nora Lee/u })).toBeVisible();
    await accessible(page);
    await panel.getByRole("button", { name: /Nora Lee/u }).click();
    await expect(chat.getByRole("button", { name: "Send an email" })).toBeEnabled();
    await accessible(page);
  });
});

test("a narrow card shows the full sending account and both dates before confirmation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto("/harness.html?card=time-off");
  const range = page.getByRole("group", { name: "Dates" });
  await expect(range.getByRole("button", { name: /Mon, Dec 21/u })).toBeVisible();
  const labels = page.locator(".frame-account, .to-edge b");
  await expect(labels).toHaveCount(3);
  expect(await labels.evaluateAll((nodes) => nodes.filter((node) => node.scrollWidth > node.clientWidth).map((node) => node.textContent))).toEqual([]);
});

test("a narrow week keeps the event name available without showing partial letters", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/harness.html?card=event&size=panel");
  const event = page.getByRole("button", { name: /^Lunch with Sam/u });
  await expect(event).toHaveAccessibleDescription(/Friday, December 18, 12 to 1 PM/u);
  await expect(event.locator(".ev-event-name")).toHaveCSS("clip-path", "inset(50%)");
});
