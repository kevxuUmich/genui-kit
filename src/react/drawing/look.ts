import { isJsonObject, type DrawnItems, type JsonValue } from "../../core";
import { rowsOf, shown } from "../../core/drawing";
import { isState } from "../../core/piece";

const SLACK = 2;
const SPREAD = 40;
const CLEAR = /^(?:transparent|rgba\(.*, 0\))$/u;
const styleOf = (element: Element, pseudo?: string) => element.ownerDocument.defaultView?.getComputedStyle(element, pseudo) ?? new CSSStyleDeclaration();
const squash = (text: string) => text.replace(/\s+/gu, "").toLowerCase();
const tagOf = (element: Element) => `<${element.localName}${element.classList.length > 0 ? ` class="${element.classList.value}"` : ""}>`;

function textBoxes(element: Element): DOMRect[] {
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  return [...range.getClientRects()].filter(({ width, height }) => width > 0 && height > 0);
}

function cutBy(element: Element, boxes: DOMRect[]): Element | null {
  const beyond = (left: number, right: number) => boxes.some((box) => box.left < left - SLACK || box.right > right + SLACK);
  for (let around: Element | null = element; around; around = around.parentElement) {
    const { overflowX, overflowY } = styleOf(around);
    if (overflowX === "visible" && overflowY === "visible") continue;
    const edge = around.getBoundingClientRect();
    const middle = ({ top, height }: DOMRect) => top + height / 2;
    if (beyond(edge.left, edge.right) || boxes.some((box) => middle(box) < edge.top || middle(box) > edge.bottom)) return around;
  }
  return beyond(0, element.ownerDocument.documentElement.clientWidth) ? element : null;
}

function spills(element: Element, boxes: DOMRect[]): boolean {
  for (let around: Element | null = element; around && around !== element.ownerDocument.body; around = around.parentElement) {
    const { backgroundColor, borderLeftWidth, borderRightWidth } = styleOf(around);
    if (CLEAR.test(backgroundColor) && parseFloat(borderLeftWidth) + parseFloat(borderRightWidth) === 0) continue;
    const { left, right } = around.getBoundingClientRect();
    return boxes.some((box) => box.left < left - SLACK || box.right > right + SLACK);
  }
  return false;
}

function covered(element: Element, [box]: DOMRect[]): boolean {
  if (!box) return false;
  return [box.left + SLACK, box.left + box.width / 2, box.right - SLACK].some((x) => {
    const top = element.ownerDocument.elementFromPoint(x, box.top + box.height / 2);
    return top !== null && !element.contains(top);
  });
}

function runsInto(element: Element, next: Element | undefined): boolean {
  const [end, start] = [textBoxes(element).at(-1), next && textBoxes(next)[0]];
  if (!end || !start) return false;
  const middle = start.top + start.height / 2;
  return middle > end.top && middle < end.bottom && start.left > end.left && start.left - end.right < SLACK;
}

function spread(shows: HTMLElement[]): Set<Element> {
  const kinds = new Set(shows.map(({ dataset }) => dataset.show));
  return new Set([...kinds].flatMap((kind) => {
    const same = shows.filter(({ dataset }) => dataset.show === kind);
    return same.filter((_, index) => index % Math.ceil(same.length / SPREAD) === 0);
  }));
}

function trouble(element: Element): string | null {
  if (!element.checkVisibility({ visibilityProperty: true })) return "is hidden";
  const boxes = textBoxes(element);
  if (boxes.every(({ width, height }) => width < SLACK || height < SLACK)) return "is too small to see";
  const cut = cutBy(element, boxes);
  if (cut) return `is cut off by ${tagOf(cut)}`;
  return spills(element, boxes) ? "is wider than the box around it" : null;
}

function wanted(value: JsonValue | undefined, items: DrawnItems): string[] {
  return rowsOf(value).flatMap((item) => {
    if (!isJsonObject(item)) return [shown(item)];
    return Object.entries(items).flatMap(([key, inner]) => (isState(key, inner) ? [] : inner.items ? wanted(item[key], inner.items) : [shown(item[key])]));
  });
}

function lookOf(row: Element): string {
  return [row, ...row.querySelectorAll("*")].flatMap((element) => [undefined, "::before", "::after"].map((pseudo) => {
    const { color, backgroundColor, borderColor, borderStyle, borderWidth, borderRadius, boxShadow, outline, fontWeight, textDecorationLine, display, fill, stroke, content } = styleOf(element, pseudo);
    return [color, backgroundColor, borderColor, borderStyle, borderWidth, borderRadius, boxShadow, outline, fontWeight, textDecorationLine, display, fill, stroke, content].join();
  })).join("|");
}

function sameStates(doc: Document, items: DrawnItems): string[] {
  return Object.entries(items).flatMap(([key, item]) => {
    if (item.items) return sameStates(doc, item.items);
    const row = isState(key, item) ? doc.querySelector(`[data-${key}]`) : null;
    if (!row) return [];
    const marked = [row, ...row.querySelectorAll(`[data-${key}]`)];
    const looks = new Set(item.values?.map((state) => {
      for (const element of marked) element.setAttribute(`data-${key}`, state);
      return lookOf(row);
    }));
    return looks.size === item.values?.length ? [] : [`${key}: two of its states look the same.`];
  });
}

export function lookProblems(doc: Document, items: DrawnItems, value: JsonValue | undefined): string[] {
  const shows = [...doc.querySelectorAll<HTMLElement>("[data-show]")].filter(({ textContent }) => textContent !== "");
  const tried = spread(shows);
  const troubled = shows.flatMap((element, index) => {
    const reason = trouble(element) ?? (tried.has(element) && covered(element, textBoxes(element)) ? "is covered by something" : runsInto(element, shows[index + 1]) ? "runs into the next value" : null);
    return reason ? [`${element.dataset.show ?? ""}: it ${reason}.`] : [];
  });
  const seen = shows.map(({ innerText }) => squash(innerText)).join("");
  const lost = wanted(value, items).every((text) => seen.includes(squash(text))) ? [] : ["Part of the value cannot be seen."];
  const { scrollWidth, clientWidth } = doc.documentElement;
  const wide = scrollWidth > clientWidth + 1 ? [`It is wider than ${String(clientWidth)}px.`] : [];
  return [...new Set([...troubled, ...lost, ...wide, ...sameStates(doc, items)])];
}
