import { expect, type Locator, type Page } from "@playwright/test";

declare global {
  interface Window {
    harness: { fill(patch: Record<string, unknown>): void; answer(context: unknown): void };
    drawn: Drawn[];
  }
}

export type Edit = (page: Page) => Promise<void>;
export type Size = "card" | "panel";
export type Drawn = { text: string; height: number; locked: boolean };

export async function fieldsAfter(page: Page, card: string, edit: Edit, size: Size = "card"): Promise<unknown> {
  await page.goto(`/harness.html?card=${card}&size=${size}`);
  await edit(page);
  return JSON.parse((await page.getByTestId("fields").textContent()) ?? "null") as unknown;
}

export async function tabTo(page: Page, role: "button" | "textbox" | "grid" | "radio", name: string | RegExp): Promise<void> {
  const target = page.getByRole(role, typeof name === "string" ? { name, exact: true } : { name });
  for (let presses = 0; presses < 40; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached ${String(name)}`);
}

export const caretOf = (page: Page, label: string) => page.getByLabel(label, { exact: true }).evaluate((element) => (element as HTMLInputElement).selectionStart);

export async function pointAt(locator: Locator) {
  await expect.poll(async () => {
    await locator.hover();
    return locator.evaluate((element) => element.matches(":hover"));
  }, { message: "The browser must hit the target before starting a drag." }).toBe(true);
}

export async function coalesceMoves(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener("pointermove", (event) => {
      if (event.buttons === 1) event.stopImmediatePropagation();
    }, { capture: true });
  });
}

export async function watchDrawn(page: Page, selector: string): Promise<() => Promise<Drawn[]>> {
  await page.evaluate((card) => {
    window.drawn = [];
    const look = () => {
      const element = document.querySelector<HTMLElement>(card);
      if (element) window.drawn.push({ text: element.textContent, height: element.offsetHeight, locked: element.querySelector("input[readonly]") !== null });
    };
    look();
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  }, selector);
  return () => page.evaluate(() => window.drawn);
}
