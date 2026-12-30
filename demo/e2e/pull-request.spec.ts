import type { Page } from "@playwright/test";
import { fixture, inviteLimit } from "../cards/pull-request/fixture";
import { pullCandidate } from "../cards/pull-request/logic";
import { expect, test } from "./fixtures";
import { fieldsAfter, tabTo } from "./harness-page";

const card = (page: Page) => page.locator(".pr");
const tab = (page: Page, name: RegExp) => card(page).getByRole("tab", { name });
const file = (page: Page, name: string) => card(page).getByRole("button", { name: new RegExp(`^${name.replaceAll(".", "\\.")}`, "u") });
const choice = (page: Page, name: string) => card(page).getByRole("radio", { name, exact: true });
const comment = (page: Page) => card(page).getByRole("textbox", { name: "Comment" });
const main = (page: Page) => page.locator('.frame-foot [data-kind="primary"]');
const fieldsOf = async (page: Page) => JSON.parse((await page.getByTestId("fields").textContent()) ?? "null") as Record<string, unknown>;

test("the description comes first, and the arrow keys reach the code with its first file open", async ({ page }) => {
  await page.goto("/harness.html?card=pull-request");
  await expect(card(page)).toContainText("Rate limit the invite endpoint #482");
  await expect(card(page)).toContainText("sam-rivera wants to merge 2 commits into main from limit-invites");
  await expect(card(page).getByRole("tabpanel", { name: "Conversation" })).toContainText("How to test");
  await expect(card(page).getByRole("img", { name: /^The Invite people dialog/u })).toBeVisible();
  await tab(page, /^Conversation/u).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, /^Files changed/u)).toBeFocused();
  await expect(tab(page, /^Files changed/u)).toHaveAttribute("aria-selected", "true");
  await expect(card(page).getByRole("tabpanel")).toHaveCount(1);
  await expect(file(page, "api/invites.ts")).toHaveAttribute("aria-expanded", "true");
  await expect(card(page).locator("mark")).toHaveText(", left: allowed.left");
  await expect(file(page, "api/limit.ts")).toHaveAttribute("aria-expanded", "false");
  await tabTo(page, "button", /^api\/limit\.ts/u);
  await page.keyboard.press("Enter");
  await expect(card(page)).toContainText("const HOUR_MS = 3_600_000;");
  await tab(page, /^Files changed/u).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(tab(page, /^Conversation/u)).toBeFocused();
  await tab(page, /^Files changed/u).click();
  await expect(file(page, "api/limit.ts")).toHaveAttribute("aria-expanded", "true");
});

test("the button says what will happen, and a comment is wanted only where GitHub wants one", async ({ page }) => {
  await page.goto("/harness.html?card=pull-request");
  await expect(main(page)).toHaveText(/^Approve/u);
  await expect(main(page)).toBeEnabled();
  await choice(page, "Request changes").click();
  await expect(main(page)).toHaveText(/^Request changes/u);
  await expect(main(page)).toBeDisabled();
  await expect(page.locator(".frame")).toContainText("Still to fill: Comment");
  await expect(page.locator("[aria-live=polite]")).toHaveText("Request changes chosen. Write a comment to continue.");
  await comment(page).fill("   ");
  await expect(main(page)).toBeDisabled();
  await comment(page).fill("Please count failed invites too.");
  await expect(main(page)).toBeEnabled();
  await expect(page.locator(".frame")).not.toContainText("Still to fill");
  await choice(page, "Approve").click();
  await expect(main(page)).toHaveText(/^Approve/u);
  await expect(comment(page)).toHaveValue("Please count failed invites too.");
});

test("the keyboard and the pointer make the same review", async ({ page }) => {
  const byPointer = await fieldsAfter(page, "pull-request", async () => {
    await choice(page, "Comment").click();
    await comment(page).fill("Nice.");
  });
  expect(byPointer).toEqual({ ...fixture.fields, verdict: "Comment", comment: "Nice." });
  const byKeyboard = await fieldsAfter(page, "pull-request", async () => {
    await choice(page, "Approve").focus();
    await page.keyboard.press("ArrowUp");
    await comment(page).focus();
    await page.keyboard.type("Nice.");
  });
  expect(byKeyboard).toEqual(byPointer);
});

test("with none named the waiting ones are listed, and picking one keeps the choice already made", async ({ page }) => {
  await page.goto("/harness.html?card=pull-request&state=unnamed");
  const waiting = card(page).getByRole("list", { name: "Waiting for your review" });
  await expect(waiting.getByRole("button")).toHaveCount(3);
  await expect(main(page)).toBeDisabled();
  await expect(card(page).getByRole("radio")).toHaveCount(0);
  await tabTo(page, "button", /^Rate limit the invite endpoint/u);
  await page.keyboard.press("Enter");
  await expect(waiting).toHaveCount(0);
  await page.evaluate((pull) => { window.harness.answer({ pull }); }, inviteLimit);
  await expect(choice(page, "Approve")).toBeChecked();
  expect(await fieldsOf(page)).toEqual({ verdict: "Approve", pull: pullCandidate(inviteLimit) });
  await expect(main(page)).toBeEnabled();
});

test("when new commits arrive no choice is made until the person chooses again", async ({ page }) => {
  await page.goto("/harness.html?card=pull-request");
  const pushed = { ...inviteLimit, head: "e07d441", commits: 3 };
  await page.evaluate((pull) => { window.harness.answer({ pull }); }, pushed);
  await expect(card(page).getByRole("status")).toContainText("New commits were pushed since this review was written.");
  await expect(card(page).getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(main(page)).toHaveText(/^Submit review/u);
  await expect(main(page)).toBeDisabled();
  await choice(page, "Approve").click();
  await expect(card(page)).not.toContainText("New commits were pushed");
  await expect(main(page)).toBeEnabled();
  expect(await fieldsOf(page)).toMatchObject({ pull: { value: { head: "e07d441" } }, verdict: "Approve" });
});

test("a description is only ever text, and loads no address of its own", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => { asked.push(request.url()); });
  await page.goto("/harness.html?card=pull-request");
  const description = '<img src=x onerror="document.title=1">\n\n![a tracker](https://tracker.example/x.png)\n\n![a trick](constructor)\n\n[a link](https://example.com)';
  await page.evaluate((pull) => { window.harness.answer({ pull }); }, { ...inviteLimit, description });
  const about = card(page).getByRole("tabpanel");
  await expect(about).toContainText('<img src=x onerror="document.title=1">');
  await expect(about).toContainText("a tracker");
  await expect(about).toContainText("[a link](https://example.com)");
  await expect(about.locator("img, a")).toHaveCount(0);
  expect(asked.filter((url) => !url.startsWith(new URL(page.url()).origin))).toEqual([]);
});

test("the panel shows every file open and leaves the review to the card", async ({ page }) => {
  await page.goto("/harness.html?card=pull-request&size=panel");
  for (const text of ["takeInvites(user.id, emails.length)", "const HOURLY = 20;", "stops a person at 20 invites an hour"]) await expect(card(page)).toContainText(text);
  await expect(card(page).getByRole("radio")).toHaveCount(0);
  await expect(card(page).getByRole("tab")).toHaveCount(0);
});

test("a picture has no preview, and long names and lines wrap inside a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/harness.html?card=pull-request");
  const long = "x".repeat(300);
  const files = [{ filename: `${"deep/".repeat(30)}end.ts`, additions: 1, deletions: 0, patch: `@@ -0,0 +1 @@\n+const a = "${long}";` }, { filename: "logo.png", additions: 0, deletions: 0, patch: null }];
  await page.evaluate((pull) => { window.harness.answer({ pull }); }, { ...inviteLimit, files, branch: long, title: long });
  await tab(page, /^Files changed/u).click();
  await file(page, "logo.png").click();
  await expect(card(page)).toContainText("No preview for this file.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  expect(await card(page).evaluate((element) => [...element.querySelectorAll("*")].filter((node) => node.getBoundingClientRect().right > element.getBoundingClientRect().right + 1).length)).toBe(0);
});

test("Agent Home stops a review for the person, and sends the one they changed it to", async ({ page }) => {
  await page.goto("/");
  const review = page.getByRole("article", { name: "Review Sam Rivera's pull request" });
  await expect(review).toContainText("Stopped because you always decide this.");
  await expect(review.getByRole("button", { name: "Approve", exact: true })).toBeEnabled();
  await expect(review.getByRole("button", { name: /Always allow/u })).toHaveCount(0);
  await review.getByRole("tab", { name: /^Files changed/u }).click();
  await expect(review).toContainText("takeInvites(user.id, emails.length)");
  await review.getByRole("radio", { name: "Request changes" }).click();
  await review.getByRole("textbox", { name: "Comment" }).fill("");
  const send = review.getByRole("button", { name: "Request changes", exact: true });
  await expect(send).toBeDisabled();
  await review.getByRole("textbox", { name: "Comment" }).fill("Please count failed invites too.");
  await send.click();
  await expect(review).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Done today" })).toContainText("Reviewed Sam Rivera's pull requestYou changed the review and the comment and sent it.");
});

test("the example opens its pull request in the chat, with the changed files beside it, and records the review", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/#chat");
  const row = page.getByRole("navigation", { name: "Sidebar" }).getByRole("button", { name: /Review a pull request.*GitHub/u });
  expect((await row.boundingBox())?.height).toBeLessThan(40);
  await row.click();
  const chat = page.locator("#chat");
  await chat.getByRole("textbox", { name: "Message the assistant" }).press("Enter");
  const open = chat.locator('.frame[data-size="card"] .pr');
  await expect(open).toContainText("Rate limit the invite endpoint #482");
  await expect(open.getByRole("radio", { name: "Approve" })).toBeChecked();
  await expect(open.getByRole("textbox", { name: "Comment" })).toHaveValue("");
  await expect(chat.locator('.frame[data-size="panel"]')).toContainText("stops a person at 20 invites an hour");
  await chat.locator('.frame[data-size="card"]').getByRole("button", { name: "Approve", exact: true }).click();
  const thread = chat.getByRole("list", { name: "Thread" });
  await expect(thread).toContainText("GitHub · simulated review");
  await expect(thread).toContainText("Rate limit the invite endpoint");
});
