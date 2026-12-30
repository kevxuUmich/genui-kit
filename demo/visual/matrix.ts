import { expect, type Page } from "@playwright/test";
import { choice, type Example } from "./cases";

export async function suggestions(page: Page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/api/genui", (route) => {
    const { op, text } = route.request().postDataJSON() as { op: string; text?: string };
    if (op !== "decide") return route.fallback();
    const probabilities = text === "email nora" ? { send_email: 0.55, none: 0.45 } : choice.probabilities;
    return route.fulfill({ json: { decision: { action: "send_email", probabilities, source: "model", model: "test" } } });
  });
  await page.goto("/#chat");
  const chat = page.getByRole("region", { name: "A chat assistant" });
  const box = chat.getByRole("textbox", { name: "Message the assistant" });
  await expect(box).toHaveValue("");
  return { chat, box };
}

export async function renderView(page: Page, name: string) {
  await page.goto(`/harness.html?view=${name}&asked`);
  const view = page.getByRole("article");
  await expect(view).toBeVisible();
  return view;
}

export async function render(page: Page, example: Example) {
  const { card, size, mode, state } = example;
  await page.goto(`/harness.html?${new URLSearchParams(example).toString()}`);
  const frame = page.locator(`.frame[data-size="${size}"]`);
  await expect(frame).toBeVisible();
  const selectors = { mail: "mail", message: "msg", issue: "is", event: "ev", "time-off": "to", calculator: "calc", venmo: "venmo", robinhood: "rh", amazon: "amz", "pull-request": "pr" };
  await expect(frame.locator(`.${selectors[card]}`)).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("data-mode", state === "uncertain" ? "record" : mode);
  if (state === "loading") await expect(frame.getByText("Filling")).toBeVisible();
  if (state === "incomplete") await expect(frame).toContainText("Still to fill: Message");
  if (state === "ambiguous") await expect(frame.getByRole("group", { name: /which/u })).toHaveCount(2);
  if (state === "error" || state === "uncertain") await expect(frame.getByRole("alert")).toBeVisible();
  if (state === "uncertain") await expect(frame.getByRole("button", { name: "Check status" })).toBeEnabled();
  if (state === "long") {
    const marker = { calculator: "123456789", venmo: "12345.67", robinhood: "123456.123456" };
    await expect(page.getByTestId("fields")).toContainText(card === "calculator" || card === "venmo" || card === "robinhood" ? marker[card] : "QuarterlyPlanning");
  }
  return frame;
}
