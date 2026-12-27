import recordings from "../src/recordings/recordings.json" with { type: "json" };
import { TENTATIVE_TEXT } from "../src/screens/phrases";
import { choice } from "../visual/cases";
import { expect, test } from "./fixtures";

const scores = (text: keyof typeof recordings.answers) => Object.values(recordings.answers[text].decision.probabilities).sort((a, b) => b - a);
const percent = (score: number) => `${String(Math.round(score * 100))}%`;

for (const width of [320, 1440]) {
  for (const mode of ["ghost", "choose"]) {
    test(`${mode} and stats share a row at ${String(width)}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      if (mode === "choose") {
        await page.route("**/api/genui", (route) => route.fulfill({
          json: { decision: { action: "send_email", probabilities: choice.probabilities, source: "model", model: "test" } },
        }));
      }
      await page.goto("/");
      await page.getByRole("textbox", { name: "Ask the agent" }).fill(mode === "ghost" ? TENTATIVE_TEXT : choice.text);
      const row = page.locator(`.gk-row[data-state="${mode}"]`);
      await expect(row.locator(".pill")).toHaveCount(mode === "ghost" ? 1 : 2);
      const details = row.getByRole("button", { name: /Decision details/u });
      await expect(details).toBeInViewport({ ratio: 1 });
      const bounds = await row.evaluate((node) => {
        const [pills, line] = Array.from(node.children, (child) => child.getBoundingClientRect());
        if (!pills || !line) throw new Error("Missing suggestion or stats");
        return {
          gap: line.left - pills.right,
          offset: Math.abs((line.top + line.bottom - pills.top - pills.bottom) / 2),
          inset: Math.abs(node.getBoundingClientRect().right - line.right),
          overflow: node.scrollWidth - node.clientWidth,
        };
      });
      expect(bounds.gap).toBeGreaterThan(0);
      expect(bounds.offset).toBeLessThan(1);
      expect(bounds.inset).toBeLessThan(1);
      expect(bounds.overflow).toBe(0);
      await details.hover();
      const tooltip = row.getByRole("tooltip");
      await expect(tooltip).toBeInViewport({ ratio: 1 });
      await expect(tooltip).toContainText(mode === "ghost" ? percent(scores(TENTATIVE_TEXT)[0] ?? 0) : "48%");
      await page.mouse.move(0, 0);
      await expect(tooltip).toBeHidden();
    });
  }
}

test("the card title opens the decision and preparation times without changing the draft", async ({ page }) => {
  await page.goto("/#chat");
  const chat = page.getByRole("region", { name: "A chat assistant" });
  const message = chat.getByRole("textbox", { name: "Message the assistant" });
  await message.fill("email nora the q3 deck");
  const card = chat.getByRole("region", { name: "Send an email" });
  const info = card.getByRole("button", { name: "Decision details" });
  await expect(info).toBeVisible();
  await expect(chat.locator(".gk-line")).toHaveCount(0);
  await message.press("Enter");
  await expect(card.getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck");
  await info.click();
  const tip = card.getByRole("tooltip");
  const [best = 0, next = 0] = scores("email nora the q3 deck");
  await expect(tip).toContainText(`Confidence ${percent(best)}`);
  await expect(tip).toContainText(`Next best match ${percent(next)}`);
  await expect(tip).toContainText(`Recorded on ${recordings.recordedAt} with ${recordings.models.decide} and ${recordings.models.write}.`);
  const steps = tip.getByRole("table", { name: "Card preparation time" });
  await expect(steps.getByRole("rowheader")).toHaveCount(5);
  await expect(steps).toContainText("Draft text");
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  await expect(card).toBeVisible();
  await expect(chat.locator(".gk-line")).toHaveCount(0);
});

test("keyboard focus reveals details and Escape closes just the tooltip", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Ask the agent" }).fill("email nora the q3 deck");
  const card = page.getByRole("region", { name: "Send an email" });
  const info = card.getByRole("button", { name: "Decision details" });
  await expect(info).toBeVisible();
  await page.keyboard.press("Tab");
  await info.focus();
  await expect(card.getByRole("tooltip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card.getByRole("tooltip")).toBeHidden();
  await expect(info).toBeFocused();
});

test.describe("touch", () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });

  test("a tap shows the stats on a small phone and a second tap hides them", async ({ page }) => {
    await page.goto("/");
    const field = page.getByRole("textbox", { name: "Ask the agent" });
    await field.fill("email nora the q3 deck");
    const card = page.getByRole("region", { name: "Send an email" });
    const info = card.getByRole("button", { name: "Decision details" });
    await expect(info).toBeVisible();
    await field.press("Enter");
    await expect(card.getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck");
    await info.tap();
    await expect(card.getByRole("tooltip")).toBeInViewport({ ratio: 1 });
    await info.tap();
    await expect(card.getByRole("tooltip")).toBeHidden();
  });
});
