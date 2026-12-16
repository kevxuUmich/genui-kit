import { expect, test, type Page } from "@playwright/test";

declare global {
  interface Window {
    harness: { fill(patch: Record<string, unknown>): void };
  }
}

type Edit = (page: Page) => Promise<void>;
type Size = "card" | "panel";

async function fieldsAfter(page: Page, card: string, edit: Edit, size: Size = "card"): Promise<unknown> {
  await page.goto(`/harness.html?card=${card}&size=${size}`);
  await edit(page);
  return JSON.parse((await page.getByTestId("fields").textContent()) ?? "null") as unknown;
}

async function tabTo(page: Page, role: "button" | "textbox", name: string): Promise<void> {
  const target = page.getByRole(role, { name, exact: true });
  for (let presses = 0; presses < 40; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached ${name}`);
}

const caretOf = (page: Page, label: string) => page.getByLabel(label, { exact: true }).evaluate((element) => (element as HTMLInputElement).selectionStart);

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

test("record mode draws what ran and edits nothing", async ({ page }) => {
  await page.goto("/harness.html?card=mail&mode=record");
  await expect(page.getByLabel("Subject", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(0);
});
