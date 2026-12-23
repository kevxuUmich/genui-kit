import type { Page, Route } from "@playwright/test";
import { expect, test } from "./fixtures";

const ASK = "create a visualization for infectious diseases";
const home = (page: Page) => page.getByRole("region", { name: "An agent home" });
const chat = (page: Page) => page.getByRole("region", { name: "A chat assistant" });
const homeBox = (page: Page) => home(page).getByRole("textbox", { name: "Ask the agent" });
const chatBox = (page: Page) => chat(page).getByRole("textbox", { name: "Message the assistant" });
const thread = (page: Page) => chat(page).getByRole("list", { name: "Thread" });

const spread = { kind: "bars", title: "How far one case spreads", unit: "people infected", period: "no immunity", rows: [{ label: "Measles", low: 12, high: 18 }] };
const routes = { kind: "table", title: "How each one spreads", columns: ["Disease", "Route"], rows: [["Measles", "Airborne"]] };
type Sent = { op: string; text: string; previous?: { title: string; parts: unknown[] } };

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
const built = (title: string, ...parts: unknown[]) => lines({ title }, ...parts.map((part) => ({ part })), { end: "done" });

test("on Agent Home a request with no card builds a view at the top of the feed", async ({ page }) => {
  await live(page, (_, route) => route.fulfill(built("Infectious diseases at a glance", spread, routes)));
  await page.goto("/");
  await homeBox(page).fill(ASK);
  await homeBox(page).press("Enter");
  const view = home(page).getByRole("article", { name: ASK });
  await expect(view).toContainText("Infectious diseases at a glance");
  await expect(view).toContainText("Estimates from the model, not looked up");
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
    { text: "make it a list", previous: { title: "At a glance", parts: [spread] } },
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
  await expect(home(page).getByRole("article", { name: "compare the planets by size" })).toContainText("all the views it can today");
  await home(page).getByRole("button", { name: "Examples" }).click();
  await page.getByRole("button", { name: ASK }).click();
  await expect(homeBox(page)).toHaveValue(ASK);
  await expect(home(page).locator('.frame[data-size="card"]')).toHaveCount(0);
  await homeBox(page).press("Enter");
  const view = home(page).getByRole("article", { name: ASK });
  await expect(view.locator(".vw-part").nth(1)).toBeVisible();
});

test("every event in a timeline lines up, however long its date is", async ({ page }) => {
  await page.goto("/harness.html?view=lists");
  const events = page.getByRole("region", { name: "Milestones" }).locator("li > div");
  await expect(events).toHaveCount(3);
  expect(new Set(await events.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().x))).size).toBe(1);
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
  const key = line.locator(".vw-key");
  await expect(key).toContainText("2020");
  const reader = line.getByRole("slider", { name: "Read World population" });
  await reader.focus();
  await reader.press("ArrowLeft");
  await expect(key).toContainText("2010");
  await expect(reader).toHaveAttribute("aria-valuetext", "2010: Asia 4.2, Africa 1.06, Europe 0.74");
  await line.locator(".vw-plot").hover({ position: { x: 1, y: 40 } });
  await expect(key).toContainText("1950");
});
