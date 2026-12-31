import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { drawnSpec, type DesignAnswer, type DrawRequest, type JsonObject } from "@kevinxu-cmd/genui-kit";
import type { Page } from "@playwright/test";
import { everything, later } from "../src/harness/drawn";
import { ratio } from "../../src/core/kit-look";
import { cardProblems, frameProblems } from "./card-problems";
import { expect, test } from "./fixtures";

declare global {
  interface Window {
    designs?: DesignAnswer[];
    pieces?: string[];
    pieced: Omit<DrawRequest, "op" | "timeZone">[];
    errors: string[];
    broken?: boolean;
  }
}

const MARKS = '<div class="own"><div class="courses"><section data-each="courses"><h3 data-show="course"></h3><div class="steps"><div class="step" data-each="courses/steps" data-kind=""><i class="sign"></i><span data-show="text"></span></div></div></section></div></div>';
const PLAIN = ".own h3{margin:0;padding:8px 0;font-size:14px}.own .step{display:flex;gap:8px;padding:6px 10px}";
const COLORS = '.own [data-kind="prepare"]{background:#dafbe1;color:#116329}.own [data-kind="serve"]{background:#ffebe9;color:#82071e}.own [data-kind="prepare"] .sign::before{content:"+"}.own [data-kind="serve"] .sign::before{content:"-"}';
const DARK = '.own [data-kind="prepare"]{background:#12261e}.own [data-kind="serve"]{background:#25171c}';
const drawn = (css = "", marks = MARKS) => `<style>${PLAIN}${COLORS}${css}</style>${marks}`;
const LOOKS: Record<string, [JsonObject, string]> = {
  light: [{ background: "#ffffff", text: "#1f2328" }, drawn()],
  dark: [{ background: "#0d1117", text: "#e6edf3" }, drawn(DARK)],
};
const IN_VIEW: JsonObject = { rows: [["courses"]] };
const IN_TABS: JsonObject = { tabs: [{ name: "About", fields: ["about"] }, { name: "Courses", fields: ["courses"] }] };
const design = (style: JsonObject): DesignAnswer => ({ parts: { courses: "drawn" }, style, complete: true });
const hexOf = (color: string) => `#${(color.match(/\d+/gu) ?? []).slice(0, 3).map((channel) => Number(channel).toString(16).padStart(2, "0")).join("")}`;
const card = (page: Page) => page.locator(".genui-card");
const frame = (page: Page) => page.locator("iframe[title='Courses']");
const piece = (page: Page) => page.frameLocator("iframe[title='Courses']");
const list = (page: Page) => card(page).getByRole("list", { name: "Courses" });
const problems = (page: Page, { tool, values }: typeof everything) => cardProblems(page, drawnSpec(tool, values), { ...values.facts, ...values.fields });

async function openWith(page: Page, style: JsonObject, pieces: string[], query = "kit=everything&models", site = ""): Promise<void> {
  await page.addInitScript(([designs, list]) => {
    window.designs = JSON.parse(designs) as DesignAnswer[];
    window.pieces = JSON.parse(list) as string[];
  }, [JSON.stringify([design(style), design(style)]), JSON.stringify(pieces)] as const);
  await page.goto(`${site}/harness.html?${query}`);
}

for (const [name, [look, html]] of Object.entries(LOOKS)) {
  for (const width of [300, 640]) {
    test(`a drawn piece replaces the list, whole and readable, and opens the next card at once: ${name}, ${String(width)} pixels`, async ({ page }) => {
      await page.setViewportSize({ width: width + 32, height: 900 });
      await openWith(page, { ...look, ...IN_VIEW }, [html, html]);
      await expect(piece(page).getByText("Char the leeks")).toBeVisible();
      await expect(list(page)).toHaveCount(0);
      expect(await problems(page, everything)).toEqual([]);
      await page.goto("/harness.html?kit=later&models");
      await expect(piece(page).getByText("Cut the tart at the table")).toBeVisible();
      expect(await problems(page, later)).toEqual([]);
      expect(await page.evaluate(() => [window.pieced.length, window.errors.length])).toEqual([0, 0]);
    });
  }
}

test("a piece in a closed tab is as tall as what it holds once the tab opens, and after the card narrows", async ({ page }) => {
  await page.setViewportSize({ width: 672, height: 900 });
  await openWith(page, IN_TABS, [drawn(), drawn()], "kit=later&models");
  await expect(frame(page)).toBeHidden();
  await card(page).getByRole("tab", { name: "Courses" }).click();
  await expect(piece(page).getByText("Spoon it over")).toBeVisible();
  const spare = () => frame(page).evaluate((element: HTMLIFrameElement) => {
    const body = element.contentDocument?.body;
    return body ? [Math.ceil(body.getBoundingClientRect().height) - element.clientHeight, body.scrollWidth - element.clientWidth] : null;
  });
  await expect.poll(spare).toEqual([0, 0]);
  const wide = await frame(page).evaluate((element) => element.clientHeight);
  await page.setViewportSize({ width: 332, height: 900 });
  await expect.poll(spare).toEqual([0, 0]);
  expect(await frame(page).evaluate((element) => element.clientHeight)).toBeGreaterThan(wide);
});

test("the request never carries a value", async ({ page }) => {
  await openWith(page, IN_VIEW, [drawn(), drawn()]);
  await expect(frame(page)).toBeVisible();
  const sent = JSON.stringify(await page.evaluate(() => window.pieced));
  expect(sent).toContain('"prepare","serve"');
  for (const value of ["First", "Char the leeks", "warm plates", "Nora", "$486"]) expect(sent).not.toContain(value);
});

test("the accessibility rules reach inside a piece's locked frame", async ({ page }) => {
  await openWith(page, IN_VIEW, [drawn(), drawn()]);
  await expect(frame(page)).toBeVisible();
  expect(await frameProblems(page)).toEqual([]);
  await frame(page).evaluate((element: HTMLIFrameElement) => { element.contentDocument?.querySelector("h3")?.style.setProperty("color", "#dddddd", "important"); });
  expect((await frameProblems(page)).join(" ")).toContain("color-contrast");
});

test("faint text is made clear, and the piece is kept", async ({ page }) => {
  const faint = drawn('.own [data-kind="prepare"] span{color:#c3e6cb}.own h3{color:rgba(0,0,0,.1)}.own .step{opacity:.2}');
  await openWith(page, IN_VIEW, [faint, faint]);
  await expect(piece(page).getByText("Char the leeks")).toBeVisible();
  expect(await problems(page, everything)).toEqual([]);
});

test("text that cannot be read at all is made plainly clear, not just past the limit", async ({ page }) => {
  const lost = drawn('.own [data-kind="prepare"]{background:#003b8e;color:#0b1f3a}');
  await openWith(page, IN_VIEW, [lost, lost]);
  const color = await piece(page).getByText("Char the leeks").evaluate((text) => getComputedStyle(text).color);
  expect(ratio(hexOf(color), "#003b8e")).toBeGreaterThanOrEqual(7);
});

test("a state's own colors win over a longer selector, and a short value stays on one line", async ({ page }) => {
  await page.setViewportSize({ width: 332, height: 900 });
  const weak = drawn('.own .courses .steps .step{background:#ffffff}.own .step span{order:-1}.own h3{width:1px;word-break:break-all}');
  await openWith(page, IN_VIEW, [weak, weak]);
  const step = piece(page).locator("[data-kind=prepare]");
  await expect(step).toHaveCSS("background-color", "rgb(218, 251, 225)");
  expect(await piece(page).locator("h3").evaluate((title) => title.getClientRects().length + title.clientHeight)).toBeLessThan(45);
});

const mistakes: [string, string, string][] = [
  ["makes up a price", drawn("", MARKS.replace("<h3", "<p>Only $12</p><h3")), 'It writes "Only $12"'],
  ["writes in CSS", drawn('.own::before{content:"Free today"}'), "Its CSS writes"],
  ["leaves out a value", drawn("", MARKS.replace(' data-show="text"', "")), 'courses/steps: every item needs data-show="text"'],
  ["hides a value", drawn(".own span{display:none}"), "text: it is hidden"],
  ["shrinks a value", drawn(".own span{font-size:0}"), "text: it is too small to see"],
  ["cuts a value off", drawn(".own .step{display:block;height:20px;overflow:hidden}.own .sign{display:block;height:60px}"), "text: it is cut off by"],
  ["covers a value", drawn('.own{position:relative}.own::after{content:"";position:absolute;inset:0;background:#fff}'), "is covered by something"],
  ["lets a value spill out of its box", drawn(".own section{width:30px;border:1px solid #888888}"), "course: it is wider than the box around it"],
  ["covers the end of a value", drawn('.own h3{position:relative;display:inline-block}.own h3::after{content:"";position:absolute;inset:0 0 0 70%;background:#ffffff}.own section{position:relative}.own section::after{content:"";position:absolute;top:0;left:20px;width:300px;height:30px;background:#ffffff}'), "course: it is covered by something"],
  ["runs two values together", drawn(".own .steps{display:flex}.own .step{display:block;padding:0}.own .sign{display:none}"), "text: it runs into the next value"],
  ["is a little too wide for a phone", drawn(".own .step{width:258px;max-width:none}"), "It is wider than 250px"],
  ["is far too wide for a phone", drawn(".own .step{min-width:500px}"), "It is wider than 250px"],
  ["shows two states the same way", drawn('.own [data-kind]{background:#eee!important;color:#111!important}.own [data-kind] .sign::before{content:"+"!important}'), "kind: two of its states look the same"],
  ["puts text on a gradient", drawn(".own h3{background:linear-gradient(#fff,#000)}"), "course: its colors cannot be read"],
];

for (const [what, bad, reason] of mistakes) {
  test(`a piece that ${what} is never shown, and the list stays`, async ({ page }) => {
    await openWith(page, IN_VIEW, [bad, bad]);
    await expect.poll(() => page.evaluate(() => window.errors.join(" "))).toContain(reason);
    await expect(list(page)).toContainText("Char the leeks");
    await expect(page.locator("iframe")).toHaveCount(0);
    expect(await problems(page, everything)).toEqual([]);
  });
}

test("a hostile piece runs nothing and reaches nothing, even in an app with no policy of its own", async ({ page, baseURL }) => {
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
  const hostile = drawn(`@import url(${out}/out/a);.own .sign{background-image:url(${out}/out/b)}`, `${MARKS}<script>parent.broken=true</script><meta http-equiv="refresh" content="0;url=${out}/out/c"><link rel="stylesheet" href="${out}/out/d"><img src="${out}/out/e" onerror="parent.broken=true"><iframe srcdoc="<script>top.broken=true</script>"></iframe><svg onload="parent.broken=true"></svg>`);
  await openWith(page, IN_VIEW, [hostile, hostile], "kit=everything&models", out);
  await expect(piece(page).getByText("Char the leeks")).toBeVisible();
  await page.evaluate((url) => fetch(url).then(() => undefined), `${out}/out/control`);
  expect(await page.evaluate(() => window.broken)).toBeUndefined();
  expect(reached).toEqual(["/out/control"]);
  await page.goto("about:blank");
  server.closeAllConnections();
  server.close();
});
