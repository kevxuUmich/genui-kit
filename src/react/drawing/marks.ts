import type { DrawnItems } from "../../core";
import { isState, pathOf } from "../../core/piece";

export const own = (root: Element, selector: string): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(selector)].filter((element) => {
    const list = element.parentElement?.closest("[data-each]");
    return !list || list === root || !root.contains(list);
  });

export const innerList = (item: Element, path: string, key: string): HTMLElement | undefined =>
  own(item, "[data-each]").find(({ dataset }) => dataset.each === pathOf(path, key));

function itemProblems(list: HTMLElement, path: string, items: DrawnItems): string[] {
  const shows = own(list, "[data-show]").map(({ dataset }) => dataset.show ?? "");
  const paths = Object.keys(items).map((key) => pathOf(path, key));
  const strange = [...shows.filter((key) => !Object.hasOwn(items, key) || items[key]?.items), ...own(list, "[data-each]").map(({ dataset }) => dataset.each ?? "").filter((each) => !paths.includes(each))];
  const missing = Object.entries(items).flatMap(([key, item]) => {
    if (item.items) return listProblems(list, pathOf(path, key), item.items);
    if (!isState(key, item)) return shows.includes(key) ? [] : [`${path}: every item needs data-show="${key}".`];
    return list.matches(`[data-${key}]`) || own(list, `[data-${key}]`).length > 0 ? [] : [`${path}: every item needs data-${key}="".`];
  });
  return [...strange.map((key) => `${path}: it has a mark for "${key}", which is not in it.`), ...missing];
}

export function listProblems(root: Element, path: string, items: DrawnItems): string[] {
  const lists = own(root, "[data-each]").filter(({ dataset }) => dataset.each === path);
  const [list] = lists;
  return list && lists.length === 1 ? itemProblems(list, path, items) : [`${path}: it needs one data-each="${path}".`];
}

export const looseProblems = (root: Element): string[] =>
  own(root, "[data-show]").length > 0 ? ["A value is outside the items, so nothing fills it."] : [];
