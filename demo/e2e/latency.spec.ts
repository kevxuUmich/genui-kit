import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const message = "tell the team standup moved to 10:30";

async function measure(page: Page) {
  const chat = page.getByRole("region", { name: "A chat assistant" });
  const box = chat.getByRole("textbox", { name: "Message the assistant" });
  await box.evaluate((input, text) => {
    const root = input.closest(".app");
    if (!root || !(input instanceof HTMLTextAreaElement)) throw new Error("The chat composer is missing.");
    const seen = (name: string) => performance.getEntriesByName(name).length > 0;
    const changed = () => {
      const primary = root.querySelector<HTMLButtonElement>('.frame[data-size="card"] button[data-kind="primary"]');
      if (!primary || !primary.getClientRects().length) return;
      if (seen("typed") && !seen("review") && primary.textContent.startsWith("Review")) performance.mark("review");
      if (seen("enter") && !primary.disabled && primary.textContent.startsWith("Post a message")) {
        performance.mark("ready");
        observer.disconnect();
      }
    };
    const observer = new MutationObserver(changed);
    observer.observe(root, { attributes: true, childList: true, subtree: true, characterData: true });
    input.addEventListener("input", () => {
      if (input.value !== text) return;
      performance.mark("typed");
      changed();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") performance.mark("enter");
    });
  }, message);
  await box.pressSequentially(message);
  const card = chat.getByRole("region", { name: "Post a message" });
  await expect(card.getByRole("button", { name: "Review", exact: true })).toBeVisible();
  await box.press("Enter");
  await expect(card.getByRole("button", { name: "Post a message" })).toBeEnabled();
  await expect(card.getByLabel("Message #team", { exact: true })).toHaveValue(/standup has moved/iu);
  return page.evaluate(() => ({
    review: performance.measure("last key to Review", "typed", "review").duration,
    ready: performance.measure("Enter to ready", "enter", "ready").duration,
  }));
}

test("the local decision and fill stay responsive while typing", async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.goto("/#chat");
  await measure(page);
  const samples = [];
  for (let i = 0; i < 7; i++) {
    await page.reload();
    samples.push(await measure(page));
  }
  const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
  await info.attach("local-latency.json", { contentType: "application/json", body: JSON.stringify(samples) });
  expect(median(samples.map((sample) => sample.review)), "Median ms from last key to Review").toBeLessThanOrEqual(500);
  expect(median(samples.map((sample) => sample.ready)), "Median ms from Enter to enabled confirmation").toBeLessThanOrEqual(300);
});
