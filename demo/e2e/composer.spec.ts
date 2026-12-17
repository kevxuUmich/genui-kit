import recordings from "../src/recordings/recordings.json" with { type: "json" };
import { capped, expect, test } from "./fixtures";

const SUGGESTION = "email dana the q3 deck";
const SUBJECT = recordings.answers[SUGGESTION].texts.subject;
const sure = (p: number) => ({ decision: { action: "send_email", probabilities: { send_email: p, none: 1 - p }, source: "model", model: "test" } });

test("a suggestion typed shows its ghost, then its card, and Enter fills it from the recordings", async ({ page }) => {
  await page.route("**/api/genui", async (route) => {
    const body = route.request().postDataJSON() as { op: string; text?: string };
    if (body.op !== "decide") return capped(route);
    return route.fulfill({ json: sure(body.text === SUGGESTION ? 0.94 : 0.55) });
  });
  await page.goto("/");
  const chat = page.getByRole("region", { name: "A chat assistant" });
  const message = chat.getByRole("textbox", { name: "Message the assistant" });
  await message.pressSequentially("email dana");
  await expect(chat.getByRole("status")).toContainText("Send an email");
  await message.pressSequentially(" the q3 deck");
  const card = chat.getByRole("region", { name: "Send an email" });
  await expect(card).toBeVisible();
  await message.press("Enter");
  await expect(card.getByLabel("Subject", { exact: true })).toHaveValue(SUBJECT);
  await expect(card).toContainText("Q3 deck.pdf");
  await expect(card.getByRole("button", { name: /Dana Lee/u })).toBeVisible();
  await expect(card.getByRole("button", { name: /Dana Ortiz/u })).toBeVisible();
});
