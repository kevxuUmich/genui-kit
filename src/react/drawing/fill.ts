import { isJsonObject, type DrawnItems, type JsonObject, type JsonValue } from "../../core";
import { idOf, readable, rowsOf, shown } from "../../core/drawing";
import { isState, pathOf } from "../../core/piece";
import { innerList, own } from "./marks";

const HIDDEN = "all:unset;position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
const SHORT = 12;
const BARE = /^\d+$/u;
const EMPTY_NAME = /^(?:number|value|count|id)$/iu;
const WHOLE = ";white-space:pre!important;flex-shrink:0!important;min-width:max-content!important;max-width:none!important";

export const countItems = (value: JsonValue | undefined, items: DrawnItems): number =>
  rowsOf(value).reduce<number>((count, item) => count + 1 + Object.entries(items).reduce((inner, [key, { items: deeper }]) => inner + (deeper && isJsonObject(item) ? countItems(item[key], deeper) : 0), 0), 0);

function said(copy: HTMLElement, states: [string, DrawnItems[string]][], row: JsonObject): void {
  const words = states.map(([key, { label }]) => {
    const value = row[key];
    return typeof value === "boolean" ? `${label}: ${shown(value)}` : readable(shown(value));
  }).filter((word) => word !== "");
  if (words.length === 0) return;
  const hidden = copy.ownerDocument.createElement("span");
  hidden.style.cssText = HIDDEN;
  hidden.textContent = `${words.join(", ")} `;
  copy.prepend(hidden);
}

function write(element: HTMLElement, item: DrawnItems[string] | undefined, value: JsonValue | undefined): void {
  const text = shown(value);
  element.textContent = item && BARE.test(text) && !EMPTY_NAME.test(item.label) && element.matches("[data-named]") ? `${item.label} ${text}` : text;
  if (element.textContent.length <= SHORT) element.style.cssText += WHOLE;
  element.after(" ");
}

export function fillList(list: HTMLElement, path: string, items: DrawnItems, value: JsonValue | undefined): void {
  const entries = Object.entries(items);
  const states = entries.filter(([key, item]) => isState(key, item));
  list.replaceWith(...rowsOf(value).map((item) => {
    const copy = list.cloneNode(true) as HTMLElement;
    const row = isJsonObject(item) ? item : {};
    for (const [key] of states) for (const element of [copy, ...copy.querySelectorAll(`[data-${key}]`)]) element.setAttribute(`data-${key}`, idOf(row[key] ?? null));
    for (const element of own(copy, "[data-show]")) write(element, items[element.dataset.show ?? ""], row[element.dataset.show ?? ""]);
    for (const [key, { items: inner }] of entries) {
      const each = inner && innerList(copy, path, key);
      if (each) fillList(each, pathOf(path, key), inner, row[key]);
    }
    said(copy, states, row);
    return copy;
  }));
}
