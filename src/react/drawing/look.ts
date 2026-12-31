import { isJsonObject, type DrawnItems, type DrawnSpec, type JsonObject, type JsonValue } from "../../core";
import { rowsOf, shown } from "../../core/drawing";
import type { Page } from "./page";

const SLACK = 2;
const FAINT = 4.5;
const TOUCH = 8;
const styleOf = (element: Element, pseudo?: string) => element.ownerDocument.defaultView?.getComputedStyle(element, pseudo) ?? new CSSStyleDeclaration();
const squash = (text: string) => text.replace(/\s+/gu, "").toLowerCase();
const isInput = (element: Element): element is HTMLInputElement | HTMLTextAreaElement => element.localName === "input" || element.localName === "textarea";

function textBoxes(element: Element): DOMRect[] {
  if (isInput(element) || element.localName === "img") return [element.getBoundingClientRect()];
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  return [...range.getClientRects()].filter(({ width, height }) => width > 0 && height > 0);
}

const tagOf = (element: Element) => `<${element.localName}${element.classList.length > 0 ? ` class="${element.classList.value}"` : ""}>`;

function cutBy(element: Element, boxes: DOMRect[]): Element | null {
  if (element.localName === "input" && element.scrollWidth > element.clientWidth + SLACK) return element;
  const width = element.ownerDocument.documentElement.clientWidth;
  const beyond = (left: number, right: number) => boxes.some((box) => box.left < left - SLACK || box.right > right + SLACK);
  for (let around: Element | null = element; around; around = around.parentElement) {
    const { overflowX, overflowY } = styleOf(around);
    if (/auto|scroll/u.test(overflowX)) return null;
    if (/auto|scroll/u.test(overflowY)) continue;
    if (!/hidden|clip/u.test(overflowX + overflowY)) continue;
    const edge = around.getBoundingClientRect();
    const middle = ({ top, height }: DOMRect) => top + height / 2;
    if (beyond(edge.left, edge.right) || boxes.some((box) => middle(box) < edge.top || middle(box) > edge.bottom)) return around;
  }
  return beyond(0, width) ? element : null;
}

function covered(element: Element, [box]: DOMRect[]): boolean {
  if (!box) return false;
  const top = element.ownerDocument.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return top !== null && !element.contains(top) && !element.closest("label")?.contains(top);
}

function lightness(color: string): { alpha: number; light: number } {
  const [red = 0, green = 0, blue = 0, alpha = 1] = (color.match(/[\d.]+/gu) ?? []).map(Number);
  const part = (value: number) => (value <= 10 ? value / 3294.6 : ((value / 255 + 0.055) / 1.055) ** 2.4);
  return { alpha, light: 0.2126 * part(red) + 0.7152 * part(green) + 0.0722 * part(blue) };
}

function faint(element: Element): boolean {
  const { light } = lightness(styleOf(element).color);
  let behind = 1;
  for (let around: Element | null = element; around; around = around.parentElement) {
    const { backgroundColor, backgroundImage } = styleOf(around);
    if (backgroundImage !== "none") return false;
    const back = lightness(backgroundColor);
    if (back.alpha <= 0.5) continue;
    behind = back.light;
    break;
  }
  return (Math.max(light, behind) + 0.05) / (Math.min(light, behind) + 0.05) < FAINT;
}

function trouble(element: Element): string | null {
  if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return "it is hidden";
  const boxes = textBoxes(element);
  if (element.localName === "img") return null;
  if (boxes.every(({ width, height }) => width < SLACK || height < SLACK)) return "it is too small to see";
  const cut = cutBy(element, boxes);
  if (cut) return cut.localName === "input" ? "its value does not fit, so make it wider, or use <textarea rows=\"1\"> for text" : `its text is cut off by ${tagOf(cut)}, so let it wrap or scroll`;
  if (covered(element, boxes)) return "something covers it";
  return faint(element) ? "it is too faint against its background" : null;
}

function leaves(value: JsonValue | undefined, items: DrawnItems | undefined): string[] {
  return rowsOf(value).flatMap((item) => {
    if (!isJsonObject(item)) return [shown(item)];
    return Object.entries(item).flatMap(([key, inner]) => (items?.[key]?.values ? [] : leaves(inner, items?.[key]?.items)));
  });
}

function lookOf(label: Element): string {
  return [label, ...label.querySelectorAll("*")].flatMap((element) => [undefined, "::before", "::after"].map((pseudo) => {
    const { color, backgroundColor, borderColor, borderWidth, boxShadow, outline, fontWeight, opacity, display, fill, stroke, content } = styleOf(element, pseudo);
    return [color, backgroundColor, borderColor, borderWidth, boxShadow, outline, fontWeight, opacity, display, fill, stroke, content].join();
  })).join("|");
}

function sameWhenChosen(label: HTMLElement): boolean {
  const radio = label.querySelector<HTMLInputElement>("input[type=radio]");
  if (!radio) return false;
  const { width, height } = radio.getBoundingClientRect();
  if (radio.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && Math.min(width, height) >= TOUCH && styleOf(radio).appearance !== "none") return false;
  const looks = [true, false].map((checked) => {
    radio.checked = checked;
    return lookOf(label);
  });
  return looks[0] === looks[1];
}

function sameWhenMarked(list: HTMLElement[], items: DrawnItems = {}): string[] {
  return Object.entries(items).flatMap(([key, { values, items: inner }]) => {
    const row = list.flatMap((element) => [element, ...element.querySelectorAll<HTMLElement>("*")]).find((element) => element.hasAttribute(`data-${key}`));
    if (!values || !row || row.querySelector(`[data-show="${key}"]`)) return sameWhenMarked(list, inner);
    const marked = [row, ...row.querySelectorAll(`[data-${key}]`)];
    const mark = (value: string) => { for (const element of marked) element.setAttribute(`data-${key}`, value); };
    const before = row.getAttribute(`data-${key}`) ?? "";
    const looks = new Set(values.map((value) => {
      mark(value);
      return lookOf(row);
    }));
    mark(before);
    const styles = values.map((value) => `[data-${key}="${value}"]`).join(", ");
    return looks.size === values.length ? [] : [`it is not clear which ${key} an item has, so write data-${key}="" on the element you style and give ${styles} different looks`];
  });
}

function choiceTrouble(labels: HTMLElement[]): string | null {
  const parts = labels.flatMap((label) => [...label.querySelectorAll("[data-label],[data-detail]")]).filter(({ textContent }) => textContent !== "");
  const found = parts.map(trouble).find((reason) => reason !== null);
  if (found) return found;
  const chosen = labels.map((label) => label.querySelector<HTMLInputElement>("input:checked")).find((radio) => radio !== null);
  const same = labels.some(sameWhenChosen);
  if (chosen) chosen.checked = true;
  return same ? "the chosen one looks the same as the others, so style :has(input:checked)" : null;
}

function partsOf(element: HTMLElement): HTMLElement[] {
  if (!element.matches("[data-each]")) return [element];
  const parts = [element, ...element.querySelectorAll<HTMLElement>("[data-show]")];
  return parts.filter((part) => part.matches("[data-show]") && (part.textContent !== "" || part.hasAttribute("src")));
}

function fieldTrouble(field: string, mine: HTMLElement[], spec: DrawnSpec, values: JsonObject, open: (element: HTMLElement) => void): string | null {
  const { kind, items } = spec.fields[field] ?? {};
  const value = values[field] ?? null;
  if (kind === "choice") {
    mine.slice(0, 1).forEach(open);
    const known = value === null || mine.some((label) => label.querySelector("input:checked"));
    return choiceTrouble(mine) ?? (known ? null : "its value is not one of the choices");
  }
  const wanted = leaves(value, items).filter((text) => text !== "");
  if (wanted.length === 0 && !mine.some(isInput)) return null;
  let seen = "";
  for (const element of mine.flatMap(partsOf)) {
    open(element);
    const reason = trouble(element);
    if (reason) return reason;
    seen += squash(isInput(element) ? element.value : element.innerText);
  }
  if (kind !== "image" && !wanted.every((text) => seen.includes(squash(text)))) return "part of its value cannot be seen";
  return sameWhenMarked(mine, items)[0] ?? null;
}

export function lookProblems({ doc, open }: Page, spec: DrawnSpec, values: JsonObject): string[] {
  const parts = [...doc.querySelectorAll<HTMLElement>("[data-field]")];
  const first = doc.querySelector<HTMLElement>("[data-tab]")?.dataset.tab ?? "";
  const show = (element: HTMLElement) => { open(element.closest<HTMLElement>("[data-panel]")?.dataset.panel ?? first); };
  const problems = Object.keys(spec.fields).flatMap((field) => {
    const mine = parts.filter(({ dataset }) => dataset.field === field);
    const reason = mine.length > 0 ? fieldTrouble(field, mine, spec, values, show) : null;
    return reason ? [`${field}: ${reason}.`] : [];
  });
  open(first);
  const { scrollWidth, clientWidth } = doc.documentElement;
  if (scrollWidth <= clientWidth + 1) return problems;
  const wide = [...doc.body.querySelectorAll("*")].filter((element) => element.getBoundingClientRect().right > clientWidth + 1).at(-1);
  return [...problems, `The card is wider than ${String(clientWidth)}px${wide ? ` because of ${tagOf(wide)}` : ""}, so let it shrink or wrap.`];
}
