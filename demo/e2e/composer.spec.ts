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
  await page.goto("/#chat");
  const chat = page.getByRole("region", { name: "A chat assistant" });
  const message = chat.getByRole("textbox", { name: "Message the assistant" });
  await message.pressSequentially("email dana");
  await expect(chat.getByRole("status", { name: "Action suggestion" })).toContainText("Send an email");
  await message.pressSequentially(" the q3 deck");
  const card = chat.getByRole("region", { name: "Send an email" });
  await expect(card).toBeVisible();
  await message.press("Enter");
  await expect(card.getByLabel("Subject", { exact: true })).toHaveValue(SUBJECT);
  await expect(card).toContainText("Q3 deck.pdf");
  await expect(card.getByRole("button", { name: /Dana Lee/u })).toBeVisible();
  await expect(card.getByRole("button", { name: /Dana Ortiz/u })).toBeVisible();
});

test("offline negation clears a pending card while negated message content stays actionable", async ({ page }) => {
  await page.goto("/#chat");
  const chat = page.getByRole("region", { name: "A chat assistant" });
  const message = chat.getByRole("textbox", { name: "Message the assistant" });
  const card = chat.getByRole("region", { name: "Send an email" });
  await message.fill("email Priya the roadmap");
  await expect(card).toBeVisible();
  await message.fill("please don't email Priya the roadmap");
  const details = chat.getByRole("button", { name: /Decision details, No action/u });
  await details.hover();
  await expect(chat.getByRole("tooltip")).toContainText("offline matcher");
  await expect(card).toHaveCount(0);
  await expect(chat.getByRole("group", { name: "Which did you mean?" })).toHaveCount(0);
  await message.fill("email Lee saying don't share the document yet");
  await expect(card).toBeVisible();
});
