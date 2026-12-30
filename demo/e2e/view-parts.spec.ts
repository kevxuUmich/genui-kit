import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

type Box = { left: number; right: number; top: number; bottom: number };

const boxesOf = (found: Locator): Promise<Box[]> =>
  found.evaluateAll((nodes) => nodes.filter((node) => node.getClientRects().length > 0).map((node) => { const { left, right, top, bottom } = node.getBoundingClientRect(); return { left, right, top, bottom }; }));
const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const overlaps = (boxes: Box[]) => boxes.flatMap((a, index) => boxes.slice(index + 1).filter((b) => overlap(a, b)));
const sidewaysRoom = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function open(page: Page, view: string, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/harness.html?view=${view}&asked`);
  await page.getByRole("article").waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function ask(page: Page, ...sent: unknown[]): Promise<void> {
  await page.addInitScript((lines) => {
    const real = window.fetch.bind(window);
    const waiting = [...lines];
    let stream: ReadableStreamDefaultController<Uint8Array>;
    const next = () => {
      stream.enqueue(new TextEncoder().encode(`${JSON.stringify(waiting.shift())}\n`));
      if (waiting.length === 0) stream.close();
    };
    Object.assign(window, { next });
    window.fetch = async (input, init) => {
      if (typeof init?.body !== "string" || !init.body.includes('"generate"')) return real(input, init);
      return new Response(new ReadableStream<Uint8Array>({ start: (made) => { stream = made; } }), { headers: { "content-type": "application/x-ndjson" } });
    };
  }, sent);
  await page.goto("/");
  const box = page.getByRole("region", { name: "An agent home" }).getByRole("textbox", { name: "Ask the agent" });
  await box.fill("draw this");
  await box.press("Enter");
  await expect(page.getByRole("article", { name: "draw this" })).toBeVisible();
}

const next = (page: Page) => page.evaluate(() => { (window as unknown as { next: () => void }).next(); });

for (const width of [320, 1440]) {
  test(`at ${String(width)}px each axis number sits just above its line, and the axis below has twice the room`, async ({ page }) => {
    await open(page, "broad", width);
    const rules = await boxesOf(page.locator(".ln-rule"));
    const numbers = await boxesOf(page.locator(".ln-rule span"));
    const [year] = await boxesOf(page.locator(".ln-x span"));
    const base = Math.max(...rules.map(({ bottom }) => bottom));
    expect(rules.length).toBeLessThanOrEqual(5);
    for (const [index, number] of numbers.entries()) {
      expect((rules[index]?.top ?? 0) - number.bottom).toBeCloseTo(4, 0);
      expect(number.left).toBe(rules[index]?.left);
    }
    expect((year?.top ?? 0) - base).toBeCloseTo(8, 0);
  });

  test(`at ${String(width)}px no two labels on a chart of fifty billions touch, and both ends are named`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const months = Array.from({ length: 50 }, (_, index) => `${["Jan", "Apr", "Jul", "Oct"][index % 4] ?? ""} ${String(2012 + Math.floor(index / 4))}`);
    await ask(page, { title: "Money" }, { part: { kind: "line", title: "Money", unit: "dollars", period: "", x: months, series: [{ label: "Money", values: months.map((_, index) => 1_200_000_000 + index * 31_000_000) }] } }, { end: "done" });
    for (let sent = 0; sent < 3; sent += 1) await next(page);
    const labels = page.locator(".ln-x span:visible");
    await expect(labels.first()).toHaveText("Jan 2012");
    await expect(labels.last()).toHaveText("Apr 2024");
    await page.evaluate(() => document.fonts.ready);
    const named = await boxesOf(page.locator(".ln-x span, .ln-rule span, .ln-value"));
    expect(named.length).toBeGreaterThan(7);
    expect(overlaps(named)).toEqual([]);
    expect(overlaps([...await boxesOf(page.locator(".ln-area")), ...await boxesOf(page.locator(".ln-rule span"))])).toEqual([]);
    expect(await sidewaysRoom(page)).toBe(0);
  });

  for (const view of ["flow", "loop", "wide", "long"]) {
    test(`at ${String(width)}px the boxes of the ${view} flow stay apart and on the card, and hold their words`, async ({ page }) => {
      await open(page, view, width);
      const boxes = await boxesOf(page.locator(".fl-box"));
      const [part] = await boxesOf(page.locator('[data-kind="flow"]'));
      expect(overlaps(boxes)).toEqual([]);
      expect(Math.min(...boxes.map(({ left }) => left))).toBeGreaterThanOrEqual((part?.left ?? 0) - 1);
      expect(Math.max(...boxes.map(({ right }) => right))).toBeLessThanOrEqual((part?.right ?? 0) + 1);
      expect(await page.locator(".fl-box").evaluateAll((nodes) => nodes.filter((node) => node.scrollWidth > node.clientWidth).length)).toBe(0);
      expect(overlaps(await boxesOf(page.locator(".fl-arrow span b")))).toEqual([]);
      expect(await sidewaysRoom(page)).toBe(0);
    });
  }
}

for (const [view, width] of [["flow", 320], ["loop", 320], ["flow", 1440], ["wide", 1440]] as const) {
  test(`at ${String(width)}px every arrow in the ${view} flow leaves the middle of one box and points at the middle of another`, async ({ page }) => {
    await open(page, view, width);
    const boxes = await boxesOf(page.locator(".fl-box"));
    const middles = (side: "top" | "bottom") => boxes.map((box) => [Math.round((box.left + box.right) / 2), Math.round(box[side])]);
    const near = (point: number[], places: number[][]) => places.some(([x = 0, y = 0]) => Math.abs(x - (point[0] ?? 0)) <= 1 && Math.abs(y - (point[1] ?? 0)) <= 1);
    const starts = (await boxesOf(page.locator(".fl-arrow i:first-child"))).map(({ left, top }) => [left, top]);
    const tips = (await boxesOf(page.locator(".fl-arrow i:nth-child(3)"))).map(({ left, right, bottom }) => [(left + right) / 2, bottom]);
    expect(tips.length).toBeGreaterThan(2);
    expect(starts.filter((point) => !near(point, middles("bottom")))).toEqual([]);
    expect(tips.filter((point) => !near(point, middles("top")))).toEqual([]);
  });
}

test("a long answer on the outer arrow of a wide flow stays on the card", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const links = [["Start", "One", "Left"], ["Start", "Two", "Middle"], ["Start", "Three", "Right"], ["Right", "Only after a second person has read it and agreed", "End"]].map(([from, answer, to]) => ({ from, answer, to, detail: "" }));
  await ask(page, { title: "Review" }, { part: { kind: "flow", title: "Review", links } }, { end: "done" });
  for (let sent = 0; sent < 3; sent += 1) await next(page);
  const answer = page.locator(".fl-arrow b", { hasText: "Only after a second person" });
  await expect(answer).toBeVisible();
  const [words] = await boxesOf(answer);
  const [part] = await boxesOf(page.locator('[data-kind="flow"]'));
  expect(words?.right).toBeLessThanOrEqual(part?.right ?? 0);
});

test("a flow three boxes wide is one column on a phone, where each box says where it leads", async ({ page }) => {
  await open(page, "wide", 320);
  expect(new Set((await boxesOf(page.locator(".fl-box"))).map(({ left }) => left)).size).toBe(1);
  await expect(page.getByText("Under 50 dollars: Refund at once")).toBeInViewport();
  await expect(page.locator(".fl-arrow").first()).toBeHidden();
});

test("a box names the step it goes back to, and a drawn arrow is still read out", async ({ page }) => {
  await open(page, "loop", 1440);
  const box = (name: string) => page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
  await expect(box("Heater on").getByText("Back to Read the room")).toBeVisible();
  await expect(box("Colder than set?")).toContainText("Yes: Heater on");
});

test("the days of a trip share a line on a wide card", async ({ page }) => {
  await open(page, "trip", 1440);
  const days = await boxesOf(page.locator('[data-kind="steps"]'));
  expect(days).toHaveLength(3);
  expect(new Set(days.map(({ top }) => top)).size).toBe(1);
  expect(overlaps(days)).toEqual([]);
});

test("a recipe adds up its times and shows the longest step", async ({ page }) => {
  await open(page, "recipe", 1440);
  await expect(page.getByRole("region", { name: "Time in all" }).getByRole("heading")).toHaveText("1 h 13 min in all");
  await expect(page.locator(".st [data-longest]")).toContainText("Bake");
  const widths = (await boxesOf(page.locator(".ts > div"))).map(({ left, right }) => right - left);
  expect(widths.indexOf(Math.max(...widths))).toBe(3);
  expect((widths[3] ?? 0) / (widths[4] ?? 1)).toBeCloseTo(35 / 15, 0);
});

test("steps with a time that cannot be added keep it, and give no total", async ({ page }) => {
  await ask(page, { title: "Bread" }, { part: { kind: "amounts", title: "You need", items: [{ label: "Flour", amount: "500 g", detail: "" }] } }, { part: { kind: "steps", title: "Method", items: [{ label: "Mix", time: "10 min", detail: "" }, { label: "Prove", time: "overnight", detail: "" }] } }, { end: "done" });
  for (let sent = 0; sent < 4; sent += 1) await next(page);
  await expect(page.getByRole("region", { name: "Method" })).toContainText("overnight");
  await expect(page.getByRole("region", { name: "Time in all" })).toHaveCount(0);
});

test("choosing a line dims the others, and choosing it again brings them back", async ({ page }) => {
  await open(page, "charts", 1440);
  const africa = page.getByRole("button", { name: "Africa 1.36" });
  const faded = page.locator("polyline[data-faded]");
  await africa.click();
  await expect(africa).toHaveAttribute("aria-pressed", "true");
  await expect(faded).toHaveCount(2);
  await africa.click();
  await expect(faded).toHaveCount(0);
});

test("a part stays where it first appeared while the rest of a plan arrives", async ({ page }) => {
  const day = (name: string) => ({ part: { kind: "steps", title: name, items: [{ label: "Walk", time: "1 h", detail: "Go early." }] } });
  const parts = [{ part: { kind: "amounts", title: "You need", items: [{ label: "Shoes", amount: "1 pair", detail: "" }] } }, day("Before"), day("Day 1"), day("Day 2"), day("Day 3"), { part: { kind: "text", title: "Last word", body: "Rest." } }];
  await page.setViewportSize({ width: 1440, height: 900 });
  await ask(page, { title: "Plan" }, ...parts, { lead: "Walk early each day and rest at the end." }, { end: "done" });
  const seen = new Map<string, string>();
  const card = page.getByRole("article", { name: "draw this" });
  for (let sent = 0; sent < parts.length + 3; sent += 1) {
    await next(page);
    await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => { requestAnimationFrame(done); }); }));
    const now = await card.evaluate((node) => {
      const from = node.getBoundingClientRect();
      return [...node.querySelectorAll("section")].map((part) => { const { x, y, width } = part.getBoundingClientRect(); return [part.getAttribute("aria-label") ?? "", [x - from.x, y - from.y, width].map(Math.round).join(" ")] as const; });
    });
    for (const [name, place] of now) {
      expect(seen.get(name) ?? place, name).toBe(place);
      seen.set(name, place);
    }
  }
  expect([...seen.keys()].toSorted()).toEqual(["Before", "Day 1", "Day 2", "Day 3", "Last word", "Time in all", "You need"]);
});
