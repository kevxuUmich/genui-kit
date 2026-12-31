import { AxeBuilder } from "@axe-core/playwright";
import { isJsonObject, type DrawnItems, type DrawnSpec, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";
import type { Page } from "@playwright/test";
import { readable, shown } from "../../src/core/drawing";

const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
type Seen = { field: string; text: string };

function written(value: JsonValue | undefined, items?: DrawnItems, values?: string[]): string[] {
  if (Array.isArray(value)) return value.flatMap((item) => written(item, items));
  if (isJsonObject(value) && items) return Object.entries(value).flatMap(([key, inner]) => written(inner, items[key]?.items, items[key]?.values));
  const text = shown(value);
  return text === "" ? [] : [values ? readable(text) : text];
}

function expected(spec: DrawnSpec, values: JsonObject): [string, string[]][] {
  return Object.entries(spec.fields).map(([field, { kind, items, choices = [] }]) => {
    if (kind === "image") return [field, []];
    if (kind === "choice") return [field, choices.flatMap(({ label, detail }) => [label, detail])];
    return [field, written(values[field], items)];
  });
}

const look = (page: Page) => page.evaluate((): { seen: Seen[]; cut: string[] } => {
  const card = document.querySelector<HTMLElement>(".genui-card");
  const parts = [...(card?.querySelectorAll<HTMLElement>("[data-field]") ?? [])].filter((part) => part.offsetParent !== null);
  const text = (part: HTMLElement) => [part.innerText, ...Array.from(part.querySelectorAll("iframe"), (frame) => frame.contentDocument?.body.innerText ?? ""), ...Array.from(part.querySelectorAll<HTMLInputElement>("input:not([type=radio]),textarea"), ({ value }) => value)].join(" ");
  const tooWide = [card, ...(card?.querySelectorAll<HTMLElement>("*") ?? [])].filter((element) => element && element.offsetParent !== null && element.clientWidth > 1 && element.scrollWidth > element.clientWidth + 1);
  const boxes = parts.map((part) => ({ field: part.dataset.field ?? "", ...part.getBoundingClientRect().toJSON() as Record<"left" | "right" | "top" | "bottom", number> }));
  const over = boxes.flatMap((one, index) => boxes.slice(index + 1).flatMap((other) => (Math.min(one.right, other.right) - Math.max(one.left, other.left) > 1 && Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > 1 ? [`${other.field}: it lies over ${one.field}.`] : [])));
  return {
    seen: parts.map((part) => ({ field: part.dataset.field ?? "", text: text(part) })),
    cut: [...over, ...tooWide.map((element) => `${element?.closest<HTMLElement>("[data-field]")?.dataset.field ?? "the card"}: it is wider than its place.`), ...(document.documentElement.scrollWidth > innerWidth ? ["the page scrolls sideways."] : [])],
  };
});

const violationsIn = async (page: Page, root: string) => {
  const { violations } = await new AxeBuilder({ page }).include(root).withTags(RULES).analyze();
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`);
};

export async function frameProblems(page: Page): Promise<string[]> {
  const drawn = await page.locator(".genui-card iframe:visible").evaluateAll((all) => all.map((frame) => {
    const root = (frame as HTMLIFrameElement).contentDocument?.documentElement.cloneNode(true) as HTMLElement;
    root.querySelector("meta")?.remove();
    return { html: root.outerHTML, width: frame.clientWidth };
  }));
  const problems: string[] = [];
  for (const { html, width } of drawn) {
    const copy = await page.context().newPage();
    await copy.setViewportSize({ width, height: 900 });
    await copy.setContent(`<!doctype html>${html}`);
    problems.push(...await violationsIn(copy, "body"));
    await copy.close();
  }
  return problems;
}

export async function cardProblems(page: Page, spec: DrawnSpec, values: JsonObject): Promise<string[]> {
  const problems = new Set<string>();
  const seen = new Map<string, string>();
  const tabs = await page.locator(".genui-card [role=tab]").all();
  for (const tab of tabs.length > 0 ? tabs : [null]) {
    await tab?.click();
    const now = await look(page);
    for (const { field, text } of now.seen) seen.set(field, `${seen.get(field) ?? ""} ${text}`);
    for (const cut of now.cut) problems.add(cut);
    for (const problem of [...await violationsIn(page, ".genui-card"), ...await frameProblems(page)]) problems.add(problem);
  }
  const plain = (text: string) => text.replace(/\s+/gu, " ").toLowerCase();
  for (const [field, texts] of expected(spec, values)) {
    const found = seen.get(field);
    if (found === undefined) problems.add(`${field}: it is not on the card.`);
    else for (const text of texts) if (!plain(found).includes(plain(text))) problems.add(`${field}: "${text}" is not shown.`);
  }
  for (const field of Object.keys(spec.fields)) if ((await page.locator(`[data-field="${field}"]`).count()) > 1) problems.add(`${field}: it is on the card twice.`);
  return [...problems];
}
