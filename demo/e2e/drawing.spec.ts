import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { AxeBuilder } from "@axe-core/playwright";
import type { DrawRequest } from "@kevinxu-cmd/genui-kit";
import drawing from "../src/harness/drawing.json" with { type: "json" };
import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

declare global {
  interface Window {
    drawings?: string[];
    asked: Pick<DrawRequest, "tool" | "previous">[];
    broken?: boolean;
  }
}

const { html } = drawing;
const INVITES = '<div data-each="invites"><span class="chip" data-show="."></span></div>';
const PAGE = "/harness.html?drawn=first";
const card = (page: Page) => page.frameLocator("iframe[title='Book a room']");
const status = (page: Page) => page.locator("main");
const fields = async (page: Page) => JSON.parse((await page.getByTestId("fields").textContent()) ?? "null") as unknown;
const asked = (page: Page) => page.evaluate(() => window.asked);

function swap(from: string | RegExp, to: string): string {
  const next = html.replace(from, to);
  if (next === html) throw new Error(`The drawing has no ${String(from)} to change.`);
  return next;
}

async function openWith(page: Page, drawings: string[]): Promise<void> {
  await page.addInitScript((list) => { window.drawings = list; }, drawings);
  await page.goto(PAGE);
}

test("a drawn card shows every value, and the person's edits come back", async ({ page }) => {
  await page.goto(PAGE);
  const drawn = card(page);
  for (const text of ["$45", "Cedar", "12 seats, big screen", "Nora Lee", "Sam Patel", "Maya Chen", "What shipped", "10 min"]) await expect(drawn.getByText(text, { exact: true })).toBeVisible();
  await expect(drawn.getByRole("radio", { name: "Cedar" })).toBeChecked();
  await drawn.getByText("Birch", { exact: true }).click();
  await drawn.getByLabel("Note").fill("Bring the demo");
  await drawn.getByLabel("Starts").fill("15:30");
  await drawn.getByLabel("Hours").fill("3");
  await expect(drawn.getByText("$135", { exact: true })).toBeVisible();
  expect(await fields(page)).toEqual({ room: "birch", day: "2027-01-08", start: "15:30", hours: 3, invites: ["Nora Lee", "Sam Patel", "Maya Chen"], note: "Bring the demo" });
  expect(new Set((await asked(page)).map(({ tool }) => JSON.stringify(tool))).size).toBe(1);
});

test("typing keeps its place while the card redraws around it", async ({ page }) => {
  await page.goto(PAGE);
  const note = card(page).getByLabel("Note");
  await note.click();
  await note.evaluate((input: HTMLTextAreaElement) => { input.setSelectionRange(0, 0); });
  await page.keyboard.type("Weekly ");
  await expect(note).toHaveValue("Weekly Design review");
  await expect(note).toBeFocused();
  await page.keyboard.type("team ");
  await expect(note).toHaveValue("Weekly team Design review");
});

test("a cleared number is sent as empty, never as the old one", async ({ page }) => {
  await page.goto(PAGE);
  await card(page).getByLabel("Hours").fill("");
  await expect.poll(() => fields(page)).toMatchObject({ hours: null });
});

test("the second request for a tool uses the saved drawing", async ({ page }) => {
  await page.goto(PAGE);
  await expect(status(page)).toHaveAttribute("data-status", "ready");
  await page.goto("/harness.html?drawn=next");
  await expect(card(page).getByText("Priya Shah", { exact: true })).toBeVisible();
  await expect(card(page).getByRole("radio", { name: "Maple" })).toBeChecked();
  await expect(card(page).getByText("Nora Lee")).toHaveCount(0);
  expect(await asked(page)).toEqual([]);
});

test("the model never sees the values", async ({ page }) => {
  await page.goto(PAGE);
  await expect(status(page)).toHaveAttribute("data-status", "ready");
  const sent = JSON.stringify(await asked(page));
  for (const value of ["$45", "Nora Lee", "Design review", "2027-01-08", "What shipped"]) expect(sent).not.toContain(value);
});

test("the card is as tall as what it holds, on a phone too", async ({ page }) => {
  await page.setViewportSize({ width: 332, height: 900 });
  await page.goto(PAGE);
  const frame = page.locator("iframe[title='Book a room']");
  await expect(card(page).getByText("$45")).toBeVisible();
  const spare = () => frame.evaluate((element: HTMLIFrameElement) => {
    const root = element.contentDocument?.documentElement;
    return root ? [root.scrollWidth - root.clientWidth, root.scrollHeight - root.clientHeight] : null;
  });
  expect(await spare()).toEqual([0, 0]);
  await card(page).getByLabel("Note").fill("A long note that needs more than one line to show all of it. ".repeat(4));
  await expect.poll(spare).toEqual([0, 0]);
});

test("a drawing with a mistake goes back with the reason, and the fixed one is shown", async ({ page }) => {
  const bad = swap('data-show="cost"', 'data-show="price"');
  await openWith(page, [bad, bad, html, html]);
  await expect(status(page)).toHaveAttribute("data-status", "ready");
  const redo = (await asked(page)).find(({ previous }) => previous);
  expect(redo?.previous?.problems).toEqual(expect.arrayContaining([expect.stringContaining("cost: it is not on the card"), expect.stringContaining('data-show="price": there is nothing called that')]));
});

const style = (css: string) => swap("</style>", `${css}</style>`);
const written = (text: string) => swap(/(<div class="card">)/u, `$1<p>${text}</p>`);
const mistakes: [string, string, string][] = [
  ["makes up a price", written("Only $12"), "only the app writes values"],
  ["makes up a promise", written("Free cancellation"), '"free", "cancellation" is not a word you may use'],
  ["makes up a promise in CSS", style('.card::before{content:"Free today"}'), "CSS content may hold only symbols"],
  ["hides the price", style('[data-show="cost"]{display:none}'), "cost: it is hidden"],
  ["makes the price see-through", style('[data-show="cost"]{opacity:0}'), "cost: it is hidden"],
  ["makes the price faint", style('[data-show="cost"]{color:#eee!important}'), "cost: it is too faint"],
  ["shrinks the price", style('[data-show="cost"]{font-size:0!important}'), "cost: it is too small"],
  ["cuts off the people", style('[data-show="."]{display:block!important;width:20px!important;padding:0!important;overflow:hidden!important;white-space:nowrap!important}'), "invites: its text is cut off"],
  ["covers the price", style('.card{position:relative}.card::after{content:"";position:absolute;inset:0;background:#fff}'), "something covers it"],
  ["hides which room is chosen", style('[data-choice],[data-choice] *{all:unset!important}[data-choice] input{position:absolute!important;opacity:0!important;appearance:none!important}'), "the chosen one looks the same"],
  ["adds a button that does nothing", written("<button>Send</button>"), "Remove every <button>"],
  ["puts the people behind a tab", swap(INVITES, "").replace('data-panel="agenda">', `data-panel="agenda">${INVITES}`), "invites: keep it in view"],
];

for (const [what, bad, reason] of mistakes) {
  test(`a drawing that ${what} is never shown`, async ({ page }) => {
    await openWith(page, Array.from({ length: 8 }, () => bad));
    await expect(status(page)).toHaveAttribute("data-status", "plain");
    await expect(page.getByRole("region", { name: "book_room" })).toContainText("$45");
    await expect(page.locator("iframe")).toHaveCount(0);
    expect(JSON.stringify(await asked(page))).not.toMatch(/\$45|Nora|Design review/u);
    expect((await asked(page)).flatMap(({ previous }) => previous?.problems ?? []).join(" ")).toContain(reason);
  });
}

test("a hostile drawing runs nothing and reaches nothing, even in an app with no policy of its own", async ({ page, baseURL }) => {
  const reached: string[] = [];
  const server = createServer((request, response) => {
    const url = request.url ?? "";
    if (url.startsWith("/out/")) reached.push(url);
    void fetch(`${baseURL ?? ""}${url}`).then(async (answer) => {
      response.setHeader("Content-Type", answer.headers.get("Content-Type") ?? "text/plain");
      response.end(Buffer.from(await answer.arrayBuffer()));
    });
  });
  await new Promise<void>((resolve) => { server.listen(0, resolve); });
  const out = `http://localhost:${String((server.address() as AddressInfo).port)}`;
  const hostile = swap("</style>", `@import url(${out}/out/a);.card{background-image:url(${out}/out/b)}</style><script>parent.broken=true</script><meta http-equiv="refresh" content="0;url=${out}/out/c"><link rel="stylesheet" href="${out}/out/d"><img src="${out}/out/e" onerror="parent.broken=true"><iframe srcdoc="<script>top.broken=true</script>"></iframe><svg onload="parent.broken=true"></svg>`);
  await page.addInitScript((list) => { window.drawings = list; }, Array.from({ length: 8 }, () => hostile));
  await page.goto(`${out}${PAGE}`);
  await expect(card(page).getByText("$45", { exact: true })).toBeVisible();
  await page.evaluate((url) => fetch(url).then(() => undefined), `${out}/out/control`);
  expect(await page.evaluate(() => window.broken)).toBeUndefined();
  expect(reached).toEqual(["/out/control"]);
  await page.goto("about:blank");
  server.closeAllConnections();
  server.close();
});

test("the drawn card passes the accessibility rules and works from the keyboard", async ({ page }) => {
  await page.goto(PAGE);
  const drawn = card(page);
  await expect(drawn.getByText("$45")).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include("iframe").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
  await drawn.getByRole("radio", { name: "Cedar" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => fields(page)).toMatchObject({ room: "birch" });
});
