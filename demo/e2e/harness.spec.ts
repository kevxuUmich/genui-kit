import { expect, test, type Page } from "@playwright/test";
import { caretOf, fieldsAfter, tabTo } from "./harness-page";

const mail = {
  byPointer: async (page: Page) => {
    await page.getByRole("button", { name: "Remove Sam Rivera" }).click();
    await page.getByRole("button", { name: "Remove Q3 deck.pdf" }).click();
    await page.getByLabel("Subject", { exact: true }).click({ clickCount: 3 });
    await page.keyboard.type("Q3 deck, final");
  },
  byKeyboard: async (page: Page) => {
    await tabTo(page, "button", "Remove Sam Rivera");
    await page.keyboard.press("Backspace");
    await tabTo(page, "textbox", "Subject");
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Q3 deck, final");
    await tabTo(page, "button", "Remove Q3 deck.pdf");
    await page.keyboard.press("Backspace");
  },
};

const message = {
  byPointer: async (page: Page) => {
    await page.getByLabel("Message #team", { exact: true }).click({ clickCount: 3 });
    await page.keyboard.type("Standup is at 10:30 today.");
  },
  byKeyboard: async (page: Page) => {
    await tabTo(page, "textbox", "Message #team");
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Standup is at 10:30 today.");
  },
};

for (const size of ["card", "panel"] as const) {
  test(`mail at ${size} size aligns both field dividers with the message`, async ({ page }) => {
    await page.goto(`/harness.html?card=mail&size=${size}`);
    await page.getByLabel("Subject", { exact: true }).focus();
    const insets = await page.locator(".mail-body").evaluate((body) => {
      const { left, right } = body.getBoundingClientRect();
      const style = getComputedStyle(body);
      const rows = Array.from(document.querySelectorAll(".mail-row"), (row) => {
        const rect = row.getBoundingClientRect();
        return [rect.left - left, right - rect.right];
      });
      return { rows, text: [Number.parseFloat(style.paddingLeft), Number.parseFloat(style.paddingRight)] };
    });
    expect(insets.text[0]).toBeGreaterThan(0);
    expect(insets.rows).toEqual([insets.text, insets.text]);
  });

  test(`mail at ${size} size: the keyboard and the pointer make the same edits`, async ({ page }) => {
    const byPointer = await fieldsAfter(page, "mail", mail.byPointer, size);
    expect(byPointer).toMatchObject({ to: [{ label: "Dana Lee" }], attachment: null, subject: "Q3 deck, final" });
    expect(await fieldsAfter(page, "mail", mail.byKeyboard, size)).toEqual(byPointer);
  });

  test(`message at ${size} size: the keyboard and the pointer make the same edits`, async ({ page }) => {
    const byPointer = await fieldsAfter(page, "message", message.byPointer, size);
    expect(byPointer).toMatchObject({ message: "Standup is at 10:30 today." });
    expect(await fieldsAfter(page, "message", message.byKeyboard, size)).toEqual(byPointer);
  });
}

test("card actions follow the visual order from Dismiss to confirmation", async ({ page }) => {
  await page.goto("/harness.html?card=mail");
  const footer = page.locator(".frame-foot");
  await footer.getByRole("button", { name: "Dismiss" }).focus();
  await page.keyboard.press("Tab");
  await expect(footer.getByRole("button", { name: "Send to agent" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(footer.getByRole("button", { name: "Send an email" })).toBeFocused();
});

test("mail: a fill line for the focused field waits until the person leaves it, and their caret stays", async ({ page }) => {
  await page.goto("/harness.html?card=mail");
  await page.getByLabel("Subject", { exact: true }).click({ position: { x: 1, y: 8 } });
  expect(await caretOf(page, "Subject")).toBe(0);
  await page.evaluate(() => { window.harness.fill({ subject: "From the fill" }); });
  expect(await caretOf(page, "Subject")).toBe(0);
  await expect(page.getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Subject", { exact: true })).toHaveValue("From the fill");
});

test("mail: a fill never writes over what the person typed", async ({ page }) => {
  await page.goto("/harness.html?card=mail");
  await page.getByLabel("Subject", { exact: true }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(", final");
  await page.evaluate(() => { window.harness.fill({ subject: "From the fill", body: "Body from the fill" }); });
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Subject", { exact: true })).toHaveValue("Q3 deck, final");
  await expect(page.getByLabel("Message body", { exact: true })).toHaveValue("Body from the fill");
});

test("mail: removing a recipient is read out by name, and focus stays in the To row", async ({ page }) => {
  await page.goto("/harness.html?card=mail");
  await tabTo(page, "button", "Remove Sam Rivera");
  await page.keyboard.press("Backspace");
  await expect(page.locator("[aria-live=polite]")).toHaveText("Removed Sam Rivera");
  await expect(page.getByRole("button", { name: "Remove Dana Lee" })).toBeFocused();
});

test("message: the panel is the channel, its recent messages with the new one in place", async ({ page }) => {
  await page.goto("/harness.html?card=message&size=panel");
  const posts = page.getByRole("listitem");
  await expect(posts).toHaveCount(4);
  await expect(posts.last()).toContainText("You");
  await expect(posts.last().getByLabel("Message #team", { exact: true })).toHaveValue(/standup has moved to 10:30/u);
  await expect(page.getByText("12 members")).toBeVisible();
});

test("file previews follow the attachment and leave the draft untouched on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/harness.html?card=mail");
  const fields = page.getByTestId("fields");
  const deck = page.getByRole("button", { name: "Preview Q3 deck.pdf" });
  await expect(deck).toBeVisible();
  const draft = await fields.textContent();
  await deck.click();
  const viewer = page.getByRole("dialog");
  await expect(viewer).toBeInViewport({ ratio: 1 });
  await viewer.getByRole("button", { name: "Close preview" }).click();
  expect(await fields.textContent()).toBe(draft);
  await page.evaluate(() => { window.harness.fill({ attachment: { id: "roadmap", label: "Roadmap 2027.pdf", detail: "Product", value: "roadmap" } }); });
  await page.getByRole("button", { name: "Preview Roadmap 2027.pdf" }).click();
  await expect(viewer.getByRole("img", { name: /2027 roadmap/u })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => { window.harness.fill({ attachment: { id: "other", label: "Other.pdf", detail: "Product", value: "other" } }); });
  await expect(page.getByText("Other.pdf", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Preview /u })).toHaveCount(0);
});

test("record mode draws what ran and edits nothing", async ({ page }) => {
  await page.goto("/harness.html?card=mail&mode=record");
  await expect(page.getByLabel("Subject", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(0);
});
