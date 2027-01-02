import { drawnSpec, type DesignAnswer, type DesignRequest, type JsonObject } from "@kevinxu-cmd/genui-kit";
import type { Page } from "@playwright/test";
import { everything, rooms } from "../src/harness/drawn";
import { cardProblems } from "./card-problems";
import { expect, test } from "./fixtures";

declare global {
  interface Window {
    designs?: DesignAnswer[];
    designed: Pick<DesignRequest, "tool">[];
  }
}

const EVERY_PART = { occasion: "title", address: "line", message: "note", menu: "tiles", seating: "list", music: "segments", photo: "banner", logo: "thumb", place: "title", rating: "subtitle", about: "paragraph", parking: "row", rules: "lines", dishes: "rows", wines: "table", total: "total" };
const ORDER = {
  tabs: [{ name: "Dishes", fields: ["dishes", "courses"] }, { name: "Wines", fields: ["wines"] }, { name: "About", fields: ["about", "parking", "rules"] }],
  rows: [["address"], ["guests", "day", "start"], ["menu"], ["seating"], ["music", "invites"], ["message"], ["total"]],
  tabsAfterRow: 1,
  lineAbove: ["total"],
};
const LOOKS: Record<string, JsonObject> = {
  light: { background: "#ffffff", field: "#ffffff", text: "#222222", quiet: "#717171", line: "#dddddd", accent: "#ff385c", radius: 12, chosen: "outline", options: "grid", titleSize: 32 },
  dark: { background: "#0d1117", field: "#161b22", text: "#e6edf3", quiet: "#8d96a0", line: "#30363d", accent: "#238636", radius: 0, chosen: "tint", radios: true, options: "stack", labels: "inside", titleSize: 16 },
  bold: { background: "#121212", field: "#2a2a2a", text: "#ffffff", quiet: "#b3b3b3", line: "#3e3e3e", accent: "#1ed760", radius: 28, chosen: "fill", radios: true, options: "grid", tabStyle: "pill", labels: "beside", capitals: true, font: "rounded" },
};
const card = (page: Page) => page.locator(".genui-card");
const fields = async (page: Page) => JSON.parse((await page.getByTestId("fields").textContent()) ?? "null") as unknown;

async function openWith(page: Page, query: string, designs: DesignAnswer[] = []): Promise<void> {
  await page.addInitScript((list) => { window.designs = JSON.parse(list) as DesignAnswer[]; }, JSON.stringify(designs));
  await page.goto(`/harness.html?${query}`);
}

for (const [name, look] of Object.entries(LOOKS)) {
  for (const width of [300, 640]) {
    test(`every part is whole, readable and labelled: ${name}, ${String(width)} pixels`, async ({ page }) => {
      await page.setViewportSize({ width: width + 32, height: 900 });
      await openWith(page, "kit=everything&models", [{ parts: EVERY_PART, style: { ...look, ...ORDER }, complete: true }]);
      await expect(card(page)).toBeVisible();
      const parts = await card(page).locator("[data-part]").evaluateAll((all) => all.map((part) => (part as HTMLElement).dataset.part));
      expect(new Set(parts)).toEqual(new Set([...Object.values(EVERY_PART), "box", "chips"]));
      expect(await cardProblems(page, drawnSpec(everything.tool, everything.values), { ...everything.values.facts, ...everything.values.fields })).toEqual([]);
    });
  }
}

test("with no models, every kind of field still has its place, and the total closes the card", async ({ page }) => {
  for (const width of [300, 640]) {
    await page.setViewportSize({ width: width + 32, height: 900 });
    await openWith(page, "kit=everything");
    expect(await cardProblems(page, drawnSpec(everything.tool, everything.values), { ...everything.values.facts, ...everything.values.fields })).toEqual([]);
    await expect(card(page).locator("[data-field]").last()).toHaveAttribute("data-field", "total");
  }
});

test("with no models, every value is on a neutral card and edits come back", async ({ page }) => {
  await openWith(page, "kit=first");
  await expect(page.locator("main")).toHaveAttribute("data-status", "ready");
  expect(await cardProblems(page, drawnSpec(rooms.tool, rooms.first), { ...rooms.first.facts, ...rooms.first.fields })).toEqual([]);
  await card(page).getByText("Birch", { exact: true }).click();
  await card(page).getByLabel("Note").fill("Bring the demo");
  await card(page).getByLabel("Starts").fill("15:30");
  await card(page).getByLabel("Hours").fill("3");
  await expect(card(page).getByText("$135", { exact: true })).toBeVisible();
  expect(await fields(page)).toEqual({ room: "birch", day: "2027-01-08", start: "15:30", hours: 3, invites: ["Nora Lee", "Sam Patel", "Maya Chen"], note: "Bring the demo" });
});

test("a saved design opens the next request at once, with its own values", async ({ page }) => {
  await openWith(page, "kit=first&models", [{ parts: {}, style: { background: "#0d1117" }, complete: true }]);
  await expect(card(page).getByRole("radio", { name: "Cedar" })).toBeChecked();
  await page.goto("/harness.html?kit=next&models");
  await expect(card(page).getByRole("radio", { name: "Maple" })).toBeChecked();
  await expect(card(page)).toHaveCSS("background-color", "rgb(13, 17, 23)");
  expect(await page.evaluate(() => window.designed.length)).toBe(0);
});

test("revoking access blocks a saved card until the server verifies the tool again", async ({ page }) => {
  const requests: unknown[] = [];
  await page.route("**/api/genui", (route) => {
    requests.push(route.request().postDataJSON());
    if (requests.length === 1) return route.fulfill({ json: { parts: {}, style: {}, complete: true } });
    return route.fulfill({ status: 403, json: { error: "forbidden" } });
  });
  await page.goto("/harness.html?kit=first&http");
  await expect(card(page)).toBeVisible();
  await page.reload();
  await expect(page.locator("main")).toHaveText("Tool unavailable");
  await expect(card(page)).toHaveCount(0);
  expect(requests).toEqual([
    expect.objectContaining({ op: "design", tool: drawnSpec(rooms.tool) }),
    expect.objectContaining({ op: "design", tool: drawnSpec(rooms.tool), checkOnly: true }),
  ]);
});

test("the plain rows stay until the request ends, and a failed one still gives a card", async ({ page }) => {
  await openWith(page, "kit=first&models");
  await expect(card(page)).toBeVisible();
  await expect(card(page).getByText("$45", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.designed.length)).toBe(1);
});

test("a choice, the tabs and the text all work from the keyboard", async ({ page, browserName }) => {
  await openWith(page, "kit=everything&models", [{ parts: EVERY_PART, style: ORDER, complete: true }]);
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await card(page).getByRole("radio", { name: "In the garden room" }).focus();
  await page.keyboard.press(`Shift+${tab}`);
  await expect(card(page).getByRole("radio", { name: "Coast" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(card(page).getByRole("radio", { name: "Farm" })).toBeChecked();
  const outline = await card(page).locator(".genui-option", { hasText: "Farm" }).evaluate((option) => getComputedStyle(option).outlineStyle);
  expect(outline).toBe("solid");
  await card(page).getByRole("tab", { name: "Dishes" }).focus();
  await page.keyboard.press("End");
  await expect(card(page).getByRole("tabpanel")).toContainText("Behind the building");
  await expect(card(page).getByRole("tab", { name: "About" })).toBeFocused();
  await page.keyboard.press(tab);
  await expect(card(page).getByRole("tabpanel")).toBeFocused();
  const message = card(page).getByLabel("Message to the cook");
  await message.evaluate((input: HTMLTextAreaElement) => { input.focus(); input.setSelectionRange(0, 0); });
  await page.keyboard.type("Hello. ");
  await expect(message).toHaveValue(/^Hello\. Two of us/u);
});

test("boxes that share a row are the same height", async ({ page }) => {
  for (const labels of ["above", "inside", "beside"]) {
    await openWith(page, `kit=first&look=${encodeURIComponent(JSON.stringify({ labels }))}`);
    const heights = await card(page).locator("input:not([type=radio])").evaluateAll((all) => all.map((input) => input.getBoundingClientRect().height));
    expect(heights).toHaveLength(3);
    expect(new Set(heights).size, `${labels}: ${heights.join(", ")}`).toBe(1);
  }
});

test("a long note grows instead of scrolling, and the card follows", async ({ page }) => {
  await openWith(page, "kit=first");
  const note = card(page).getByLabel("Note");
  const before = await note.evaluate((input) => input.clientHeight);
  await note.fill(Array.from({ length: 12 }, (_, line) => `Line ${String(line)}`).join("\n"));
  const after = await note.evaluate((input) => [input.clientHeight, input.scrollHeight]);
  expect(after[0]).toBeGreaterThan(before * 4);
  expect(after[1]).toBe(after[0]);
});

test("an app's own elements keep their look beside a card", async ({ page }) => {
  await openWith(page, "kit=first");
  const margins = await page.evaluate(() => {
    const own = document.createElement("div");
    own.dataset.part = "banner";
    own.dataset.labels = "inside";
    own.innerHTML = "<p>Mine</p><label class='mine'>Mine</label>";
    document.body.append(own);
    return [getComputedStyle(own).margin, getComputedStyle(own.querySelector("p") ?? own).marginTop];
  });
  expect(margins).toEqual(["0px", "14px"]);
});

test("a sharing approval shows the recipient, URL, invalid date and price without exposing runtime data", async ({ page }) => {
  const images: string[] = [];
  await page.route("https://images.example.test/**", (route) => {
    images.push(route.request().url());
    return route.abort();
  });
  const style = { tabs: [{ fields: ["notes"] }, { fields: ["total"] }] };
  await openWith(page, "kit=access&models", [{ parts: { total: "drawn" }, style, complete: true }]);
  await expect(card(page)).toContainText("person@example.test");
  await expect(card(page)).toContainText("viewer");
  await expect(card(page).getByLabel("Destination")).toHaveValue("https://images.example.test/test.png");
  await expect(card(page).getByLabel("Day")).toHaveValue("2027-02-30");
  await expect(card(page).getByRole("radio", { name: "Null" })).toBeChecked();
  await card(page).getByText("1 (string)", { exact: true }).click();
  expect(await fields(page)).toMatchObject({ role: "1" });
  await expect(card(page).locator("[data-field=total]")).toBeVisible();
  await expect(card(page)).toContainText("450");
  expect(images).toEqual([]);
  expect(await page.evaluate(() => window.pieced)).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify([window.designed, localStorage]))).not.toContain("person@example.test");
});

test("membership changes and case-sensitive account names are distinguishable", async ({ page }) => {
  for (const action of ["Add", "Remove"]) {
    await openWith(page, `kit=${action.toLowerCase()}`);
    const member = card(page).locator("[data-field=member]");
    await expect(member).toContainText(`${action} ada@example.test`);
    await expect(member).not.toContainText(action === "Add" ? "Remove" : "Add");
    await expect(card(page).getByRole("radio", { name: /"WORK"/u })).toBeChecked();
    await card(page).getByText(/"work"/u).click();
    expect(await fields(page)).toMatchObject({ account: "work" });
  }
});

test("editing through a pending lookup keeps focus without rechecking access on every keystroke", async ({ page }) => {
  const requests: unknown[] = [];
  await page.route("**/api/genui", (route) => {
    requests.push(route.request().postDataJSON());
    if (requests.length === 1) return route.fulfill({ json: { parts: { note: "note" }, style: {}, complete: true } });
    return route.fulfill({ status: 403, json: { error: "forbidden" } });
  });
  await page.goto("/harness.html?kit=add&http&refresh");
  const note = card(page).getByLabel("Note");
  await note.focus();
  await page.keyboard.type("hello");
  await expect(note).toBeFocused();
  await expect(note).toHaveValue("hello");
  await expect(page.locator("main")).toHaveAttribute("data-status", "refreshing");
  await expect(card(page)).not.toContainText("$4");
  await page.getByRole("button", { name: "Finish lookup" }).click();
  await expect(card(page)).toContainText("$4");
  await expect(note).toHaveValue("hello");
  expect(requests).toHaveLength(1);
  await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await expect(page.locator("main")).toHaveText("Tool unavailable");
  expect(requests[1]).toMatchObject({ op: "design", checkOnly: true });
});

test("a dropped connection keeps the card and what was typed, without approval until access is checked again", async ({ page }) => {
  let online = true;
  await page.route("**/api/genui", (route) => {
    if (!online) return route.abort("internetdisconnected");
    return (route.request().postDataJSON() as { checkOnly?: true }).checkOnly ? route.fulfill({ status: 204 }) : route.fulfill({ json: { parts: { note: "note" }, style: {}, complete: true } });
  });
  await page.goto("/harness.html?kit=add&http");
  const status = page.locator("main");
  const note = card(page).getByLabel("Note");
  await note.fill("hello");
  await expect(status).toHaveAttribute("data-status", "ready");
  online = false;
  await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await expect(status).toHaveAttribute("data-status", "refreshing");
  await expect(note).toBeFocused();
  await expect(note).toHaveValue("hello");
  online = true;
  await expect(status).toHaveAttribute("data-status", "ready");
  await expect(note).toHaveValue("hello");
});
