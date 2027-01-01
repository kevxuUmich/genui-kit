import { expect, test } from "@playwright/test";
import { library, pageUrl } from "../../demo/library";
import { builtFiles } from "./built";

test("the gallery links every part to a built page with its own preview", async ({ page }) => {
  const files = new Set(builtFiles());
  await page.goto("/design-system");
  const gallery = page.frameLocator('iframe[title="Design system preview"]');
  await expect(gallery.locator(".tile > a")).toHaveCount(library.length);
  await expect(gallery.locator("[data-name=chips] .frame-chip").first()).toBeVisible();
  const urls = await gallery.locator(".tile > a").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(urls).toEqual(library.map(pageUrl));
  for (const item of library) {
    expect(files.has(`${pageUrl(item).slice(1)}/index.html`)).toBe(true);
    expect(files.has(`preview/${item.id}/index.html`)).toBe(true);
  }
  await expect.poll(async () => page.locator("iframe").evaluate((frame) => frame.getBoundingClientRect().height)).toBeGreaterThan(1000);
});

for (const path of ["", "/foundations/colors", "/components/panel", "/components/sidebar", "/screens/chat-assistant"]) {
  test(`the wheel scrolls the page from over the preview on /design-system${path}`, async ({ page }) => {
    await page.goto(`/design-system${path}`);
    await expect(page.frameLocator("iframe").locator("main").first()).toBeVisible();
    await page.locator("iframe").hover();
    const scrolled = () => page.evaluate(() => window.scrollY);
    const start = await scrolled();
    await expect.poll(async () => {
      await page.mouse.wheel(0, 400);
      return scrolled();
    }).toBeGreaterThan(start);
  });
}

test("the details preview fits every activity column on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/preview/details");
  const days = page.locator(".activity i");
  for (const day of [days.first(), days.last()]) {
    await expect(day).toBeInViewport({ ratio: 1 });
    await day.hover();
    await expect(day).toHaveAttribute("data-current", "");
    await expect(page.getByRole("tooltip")).toBeInViewport({ ratio: 1 });
  }
});

test("the colors page leaves other companies' brand colors out", async ({ page }) => {
  await page.goto("/design-system/foundations/colors");
  const swatches = page.frameLocator("iframe").locator(".colors code");
  const rows = page.locator(".prose table td:first-child");
  for (const names of [swatches, rows]) {
    await expect(names.filter({ hasText: "--calendar" })).toHaveCount(1);
    await expect(names.filter({ hasText: /^--(?:venmo|robinhood|amazon|github)$/u })).toHaveCount(0);
  }
});

test("a mail preview uses the screenshot states, accepts edits and switches to the panel", async ({ page }) => {
  await page.goto("/design-system/look-alikes/mail");
  const frame = page.frameLocator("iframe");
  const subject = frame.getByLabel("Subject", { exact: true });
  await subject.fill("New subject");
  await expect(subject).toHaveValue("New subject");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(subject).toHaveValue("Q3 deck");
  await page.getByLabel("Preview state").selectOption("ambiguous");
  await expect(frame.locator(".frame-chip").first()).toBeVisible();
  await page.getByRole("button", { name: "Panel", exact: true }).click();
  await expect(frame.locator('.frame[data-size="panel"]')).toBeVisible();
  await page.getByRole("button", { name: "Switch preview theme" }).click();
  await expect(frame.locator("html")).toHaveAttribute("data-preview", "dark");
});

test("the composer can open each example without contacting the model route", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/api/genui")) requests.push(request.url()); });
  await page.goto("/design-system/components/composer");
  const frame = page.frameLocator("iframe");
  await expect(frame.locator(".composer")).toBeVisible();
  for (const [state, selector] of [["ghost", ".pill[data-ghost]"], ["choose", ".pill-q"], ["committed", ".frame-foot .btn"], ["open", ".frame-chip"]] as const) {
    await page.getByLabel("Preview state").selectOption(state);
    await expect(frame.locator(selector).first()).toBeVisible();
  }
  expect(requests).toEqual([]);
});

test("the chat preview opens at the chat screen with its own stylesheet", async ({ page }) => {
  await page.goto("/design-system/screens/chat-assistant");
  const frame = page.frameLocator("iframe");
  await expect(frame.locator("#chat")).toBeVisible();
  await expect(frame.locator("html")).toHaveCSS("font-size", "13px");
  await expect(page.locator("html")).toHaveCSS("font-size", "16px");
  await expect(page.locator("body")).toHaveCSS("font-family", /ABC Diatype/u);
  await expect(page.locator(".prose code").first()).toHaveCSS("font-family", /ABC Diatype Mono/u);
});

test("every symbol in the icon preview has visible artwork", async ({ page }) => {
  await page.goto("/preview/icons");
  const symbols = page.locator(".cluster span[title]");
  await expect(symbols.first()).toBeVisible();
  await expect.poll(() => symbols.evaluateAll((items) => items.flatMap((item) => {
    const bounds = item.querySelector("svg")?.getBBox();
    return bounds && Math.max(bounds.width, bounds.height) > 0 ? [] : [item.getAttribute("title")];
  }))).toEqual([]);
});
