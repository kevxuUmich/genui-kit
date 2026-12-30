import type { Page, Route } from "@playwright/test";
import { expect, test } from "./fixtures";

const ASK = "create a visualization for infectious diseases";
const home = (page: Page) => page.getByRole("region", { name: "An agent home" });
const chat = (page: Page) => page.getByRole("region", { name: "A chat assistant" });
const homeBox = (page: Page) => home(page).getByRole("textbox", { name: "Ask the agent" });
const chatBox = (page: Page) => chat(page).getByRole("textbox", { name: "Message the assistant" });
const thread = (page: Page) => chat(page).getByRole("list", { name: "Thread" });

const spread = { kind: "bars", title: "How far one case spreads", unit: "people infected", period: "no immunity", rows: [{ label: "Measles", low: 12, high: 18 }, { label: "Flu", low: 1, high: 2 }], highlight: "Measles" };
const routes = { kind: "table", title: "How each one spreads", columns: ["Disease", "Route"], rows: [["Measles", "Airborne"]] };
type Sent = { op: string; text: string; previous?: { title: string; lead: string; parts: unknown[] } };
const LEAD = "Measles spreads further than any other disease here.";

async function live(page: Page, answer: (sent: Sent, route: Route) => Promise<void>): Promise<Sent[]> {
  const asked: Sent[] = [];
  await page.route("**/api/genui", async (route) => {
    const sent = route.request().postDataJSON() as Sent;
    if (sent.op !== "generate") return route.fallback();
    asked.push(sent);
    return answer(sent, route);
  });
  return asked;
}

const lines = (...all: unknown[]) => ({ contentType: "application/x-ndjson", body: all.map((line) => `${JSON.stringify(line)}\n`).join("") });
const built = (title: string, ...parts: unknown[]) => lines({ title }, ...parts.map((part) => ({ part })), { lead: LEAD }, { end: "done" });

test("on Agent Home a request with no card builds a view at the top of the feed", async ({ page }) => {
  await live(page, (_, route) => route.fulfill(built("Infectious diseases at a glance", spread, routes)));
  await page.goto("/");
  await homeBox(page).fill(ASK);
  await homeBox(page).press("Enter");
  const view = home(page).getByRole("article", { name: ASK });
  await expect(view.getByRole("status")).toHaveText(LEAD);
  await expect(view).not.toContainText("Infectious diseases at a glance");
  await expect(view).toContainText("From the model, not looked up");
  await expect(view.getByRole("region", { name: "How far one case spreads" })).toContainText("12 to 18");
  await expect(view.getByRole("table")).toContainText("Airborne");
  await expect(homeBox(page)).toHaveValue("");
  await expect(view).toBeInViewport();
  const above = await view.evaluate((node) => {
    const feed = document.querySelector("#decisions");
    return feed ? Boolean(node.compareDocumentPosition(feed) & Node.DOCUMENT_POSITION_FOLLOWING) : false;
  });
  expect(above).toBe(true);
});

test("in Chat Assistant the request and its view go into the thread, and a follow-up builds on the view", async ({ page }) => {
  const asked = await live(page, (sent, route) => route.fulfill(sent.previous ? built("As a list", routes) : built("At a glance", spread)));
  await page.goto("/#chat");
  await chatBox(page).fill(ASK);
  await chatBox(page).press("Enter");
  await expect(thread(page).getByText(ASK)).toBeVisible();
  await expect(thread(page).getByRole("article", { name: "At a glance" })).toContainText("Measles");
  await chatBox(page).fill("make it a list");
  await chatBox(page).press("Enter");
  await expect(thread(page).getByRole("article", { name: "As a list" })).toContainText("Airborne");
  await expect(thread(page).getByRole("article")).toHaveCount(2);
  expect(asked.map(({ text, previous }) => ({ text, previous }))).toEqual([
    { text: ASK, previous: undefined },
    { text: "make it a list", previous: { title: "At a glance", lead: LEAD, parts: [spread] } },
  ]);
});

test("a message that wants no view stays on screen on both", async ({ page }) => {
  await live(page, (_, route) => route.fulfill(lines({ end: "none" })));
  await page.goto("/");
  await homeBox(page).fill("thanks, that helps");
  await homeBox(page).press("Enter");
  const kept = home(page).getByRole("article", { name: "thanks, that helps" });
  await expect(kept).toContainText("There was nothing to draw.");
  await expect(kept.getByRole("button")).toHaveCount(0);
  await page.getByRole("link", { name: "Chat Assistant" }).click();
  await chatBox(page).fill("thanks again");
  await chatBox(page).press("Enter");
  await expect(thread(page).getByText("thanks again")).toBeVisible();
  await expect(thread(page).getByRole("article")).toHaveCount(0);
});

test("Continue in chat opens the thread with the request, and the view keeps building there", async ({ page }) => {
  let finish: () => void = () => undefined;
  const held = new Promise<void>((resolve) => { finish = resolve; });
  await live(page, async (_, route) => {
    await held;
    await route.fulfill(built("At a glance", spread));
  });
  await page.goto("/");
  await homeBox(page).fill(ASK);
  await homeBox(page).press("Enter");
  const open = home(page).getByRole("article", { name: ASK }).getByRole("button", { name: "Continue in chat" });
  await open.click();
  await expect(chatBox(page)).toBeFocused();
  await expect(thread(page).getByText(ASK, { exact: true })).toBeVisible();
  await expect(thread(page).getByRole("article")).toContainText("Building a view");
  finish();
  await expect(thread(page).getByRole("article", { name: "At a glance" })).toContainText("Measles");
  await page.getByRole("link", { name: "Agent Home" }).click();
  await open.click();
  await expect(thread(page).getByRole("article")).toHaveCount(1);
});

test("a view cut off partway keeps its parts, and trying again finishes it", async ({ page }) => {
  let tries = 0;
  await live(page, (_, route) => {
    tries += 1;
    return route.fulfill(tries === 1 ? lines({ title: "At a glance" }, { part: spread }, { end: "cut" }) : built("At a glance", spread, routes));
  });
  await page.goto("/#chat");
  await chatBox(page).fill(ASK);
  await chatBox(page).press("Enter");
  const view = thread(page).getByRole("article");
  await expect(view).toContainText("The view stopped before it was finished.");
  await expect(view).toContainText("Measles");
  await view.getByRole("button", { name: "Try again" }).click();
  await expect(view).toContainText("Airborne");
  await expect(view.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("once the day's views are used up, the example still opens and any other request stays and says why", async ({ page }) => {
  await page.goto("/");
  await homeBox(page).fill("compare the planets by size");
  await homeBox(page).press("Enter");
  await expect(home(page).getByRole("article", { name: "compare the planets by size" })).toContainText("it has reached the limit I set for today");
  await home(page).getByRole("button", { name: "Examples" }).click();
  await page.getByRole("button", { name: ASK }).click();
  await expect(homeBox(page)).toHaveValue(ASK);
  await expect(home(page).locator('.frame[data-size="card"]')).toHaveCount(0);
  await homeBox(page).press("Enter");
  const view = home(page).getByRole("article", { name: ASK });
  await expect(view.locator(".vw-part").nth(1)).toBeVisible();
});

test("a view without a headline is headed by its title", async ({ page }) => {
  await live(page, (_, route) => route.fulfill(lines({ title: "At a glance" }, { part: spread }, { end: "done" })));
  await page.goto("/");
  await homeBox(page).fill(ASK);
  await homeBox(page).press("Enter");
  await expect(home(page).getByRole("article", { name: ASK }).getByRole("status")).toHaveText("At a glance");
});

const places = async (page: Page, view: string) => {
  await page.goto(`/harness.html?view=${view}&asked`);
  await page.getByRole("article").waitFor();
  await page.evaluate(() => document.fonts.ready);
  const card = await page.getByRole("article").boundingBox();
  const tops = await page.locator(".vw-row, .vw-part").evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().y));
  return tops.slice(0, 2).map((top) => top - (card?.y ?? 0));
};

for (const width of [320, 390, 560, 700, 1440]) {
  test(`at ${String(width)}px the longest headline takes the place kept for it, and nothing moves`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const before = await places(page, "building");
    expect(before).toHaveLength(2);
    expect(await places(page, "headline")).toEqual(before);
    expect(await places(page, "cut")).toEqual(before);
  });
}

for (const width of [320, 390, 560, 700, 1440]) {
  test(`at ${String(width)}px the caption sits right under the headline, however short`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const view of ["trip", "headline", "building", "cut"]) {
      await page.goto(`/harness.html?view=${view}&asked`);
      const [said, caption] = await Promise.all([page.getByRole("status").boundingBox(), page.locator(".vw-from").boundingBox()]);
      expect((caption?.y ?? 0) - (said?.y ?? 0) - (said?.height ?? 0), view).toBeCloseTo(8, 0);
    }
  });
}

test("two short parts share a line on a wide card, and stack on a phone", async ({ page }) => {
  await page.goto("/harness.html?view=pair&asked");
  const boxes = () => page.locator('.vw-part:is([data-kind="bars"], [data-kind="stats"])').evaluateAll((nodes) => nodes.map((node) => { const { x, y, right, bottom } = node.getBoundingClientRect(); return { x, y, right, bottom }; }));
  const [chart, tile] = await boxes();
  expect(tile?.y).toBe(chart?.y);
  expect(tile?.bottom).toBe(chart?.bottom);
  expect(tile?.x).toBeGreaterThanOrEqual(chart?.right ?? Infinity);
  await page.setViewportSize({ width: 390, height: 900 });
  const [above, below] = await boxes();
  expect(below?.x).toBe(above?.x);
  expect(below?.y).toBeGreaterThanOrEqual(above?.bottom ?? Infinity);
});

test("on the widest card, a chart beside a figure still puts each bar under its label", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const figure = { kind: "stats", title: "Deaths", period: "", items: [{ label: "Deaths a year", value: "About 10 million", detail: "worldwide" }] };
  await live(page, (_, route) => route.fulfill(built("At a glance", spread, figure)));
  await page.goto("/#chat");
  await chatBox(page).fill(ASK);
  await chatBox(page).press("Enter");
  const row = thread(page).locator('.vw-row[data-across="2"] .vw-bars li').first();
  await expect(row).toBeVisible();
  const [label, bar] = await row.locator(":scope > :first-child, .vw-track").evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()));
  expect(bar?.top).toBeGreaterThanOrEqual(label?.bottom ?? Infinity);
});

test("only the bar the headline names is lit", async ({ page }) => {
  await page.goto("/harness.html?view=pair&asked");
  const colors = await page.locator(".vw-bars li i:not([data-reach])").evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundColor));
  expect(new Set(colors).size).toBe(2);
  expect(colors.filter((color) => color === colors[0])).toHaveLength(1);
});

test("a matrix keeps its things side by side on a phone, and says yes and no in words", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/harness.html?view=matrix");
  const matrix = page.getByRole("region", { name: "Key traits of three databases" }).getByRole("table");
  const at = (names: string[]) => Promise.all(names.map(async (name) => matrix.getByRole("columnheader", { name }).boundingBox()));
  const heads = await at(["PostgreSQL", "MySQL", "SQLite"]);
  expect(new Set(heads.map((box) => box?.y)).size).toBe(1);
  expect(new Set(heads.map((box) => box?.x)).size).toBe(3);
  const needed = matrix.getByRole("row", { name: "Server process needed" });
  await expect(needed.getByRole("cell")).toHaveText(["Yes", "Yes (one)", "No, it runs in the app"]);
  await expect(needed.locator("svg")).toHaveCount(3);
  const cells = await needed.getByRole("cell").evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().x));
  expect(cells).toEqual(heads.map((box) => box?.x));
});

test("no word in a table or a matrix breaks in half on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  for (const view of ["pair", "matrix"]) {
    await page.goto(`/harness.html?view=${view}`);
    await page.evaluate(() => document.fonts.ready);
    const broken = await page.locator("table :is(th, td):not(:has(.sr))").evaluateAll((cells) => cells.flatMap((cell) => {
      const text = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT).nextNode();
      return [...(text?.textContent ?? "").matchAll(/\p{L}+/gu)].filter(({ index, 0: word }) => {
        const range = document.createRange();
        if (!text) return false;
        range.setStart(text, index);
        range.setEnd(text, index + word.length);
        return new Set([...range.getClientRects()].map(({ top }) => top)).size > 1;
      }).map(([word]) => word);
    }));
    expect(broken).toEqual([]);
  }
});

test("shares name what is left over, in the list and in the table", async ({ page }) => {
  await page.goto("/harness.html?view=matrix");
  const shares = page.getByRole("region", { name: "Electricity by source" });
  await expect(shares.getByRole("listitem").last()).toHaveText("Other4%");
  await shares.getByRole("button", { name: "Show as table: Electricity by source" }).click();
  await expect(shares.getByRole("row", { name: "Other 4%" })).toBeVisible();
});

test("every event in a timeline lines up, across a wide card and down a phone", async ({ page }) => {
  await page.goto("/harness.html?view=lists");
  const events = page.getByRole("region", { name: "Milestones" }).locator("li > div");
  await expect(events).toHaveCount(3);
  const placesAlong = (axis: "x" | "y") => events.evaluateAll((nodes, side) => new Set(nodes.map((node) => node.getBoundingClientRect()[side])).size, axis);
  expect([await placesAlong("x"), await placesAlong("y")]).toEqual([3, 1]);
  await page.setViewportSize({ width: 320, height: 900 });
  expect([await placesAlong("x"), await placesAlong("y")]).toEqual([1, 3]);
});

test("a chart swaps for its table and back, and a line reads out each point by keyboard and pointer", async ({ page }) => {
  await page.goto("/harness.html?view=charts");
  const bars = page.getByRole("region", { name: "How far one case spreads" });
  await expect(page.getByRole("region", { name: "How far one case spreads" })).toContainText("Measles");
  await bars.getByRole("button", { name: "Show as table: How far one case spreads" }).click();
  await expect(page.getByRole("table")).toContainText("12 to 18");
  await page.getByRole("button", { name: "Show as chart: How far one case spreads" }).click();
  await expect(page.getByRole("table")).toHaveCount(0);
  const line = page.getByRole("region", { name: "World population" });
  const key = line.locator(".ln-key");
  await expect(key).toContainText("2020");
  const reader = line.getByRole("slider", { name: "Read World population" });
  await reader.focus();
  await reader.press("ArrowLeft");
  await expect(key).toContainText("2010");
  await expect(reader).toHaveAttribute("aria-valuetext", "2010: Asia 4.2, Africa 1.06, Europe 0.74");
  await line.locator(".ln-area").hover({ position: { x: 1, y: 40 } });
  await expect(key).toContainText("1950");
});
