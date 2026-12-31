import { canonicalJson, isJsonObject, type DrawnItems, type DrawnSpec, type JsonObject, type JsonValue } from "../../core";
import { IMAGE, idOf, rowsOf, shown } from "../../core/drawing";
import { outer } from "./slots";

type Fill = (values: JsonObject) => void;
const PICTURE = /^(?:data:image\/|https:\/\/)/iu;

const SITE = /^https:\/\/[\w.-]+(?::\d+)?(?=\/)/iu;

function picturesIn(value: JsonValue | undefined, known = false): string[] {
  if (typeof value === "string") return PICTURE.test(value) && (known || IMAGE.test(value)) ? [value] : [];
  if (typeof value !== "object" || value === null) return [];
  return Object.values(value).flatMap((item) => picturesIn(item, known));
}

export function pictureSites(spec: DrawnSpec, values: JsonObject): string {
  const pictures = Object.entries(values).flatMap(([field, value]) => picturesIn(value, spec.fields[field]?.kind === "image"));
  return [...new Set(pictures.flatMap((url) => (url.startsWith("data:") ? "data:" : SITE.exec(url)?.[0] ?? [])))].sort().join(" ") || "'none'";
}

function fillShow(element: HTMLElement, value: JsonValue | undefined): void {
  const text = shown(value);
  if (element.localName !== "img") {
    if (element.textContent !== text) element.textContent = text;
  } else if (!PICTURE.test(text)) element.removeAttribute("src");
  else if (element.getAttribute("src") !== text) element.setAttribute("src", text);
}

function bindList(list: HTMLElement, items: DrawnItems | undefined): Fill {
  const key = list.dataset.each ?? "";
  const end = list.ownerDocument.createComment("");
  const kinds = Object.entries(items ?? {}).filter(([name, { values }]) => values && /^(?!(?:show|each|field)$)[a-z][\w-]*$/iu.test(name)).map(([name]) => name);
  let copies: HTMLElement[] = [];
  let last: string | null = null;
  list.replaceWith(end);
  return (values) => {
    const next = canonicalJson(values[key] ?? null);
    if (next === last) return;
    last = next;
    for (const copy of copies) copy.remove();
    copies = rowsOf(values[key]).map((item) => {
      const copy = list.cloneNode(true) as HTMLElement;
      const row: JsonObject = isJsonObject(item) ? item : { ".": item };
      for (const kind of kinds) for (const element of [copy, ...copy.querySelectorAll(`[data-${kind}]`)]) element.setAttribute(`data-${kind}`, idOf(row[kind] ?? null));
      bindScope(copy, items ?? {})(row);
      return copy;
    });
    end.before(...copies);
  };
}

export function bindScope(root: HTMLElement, items: Record<string, { items?: DrawnItems | undefined }>): Fill {
  const shows = outer(root, "[data-show]").filter((element) => !element.matches("[data-each]"));
  if (root.matches("[data-each][data-show]")) shows.push(root);
  const fills = outer(root, "[data-each]").map((list) => bindList(list, items[list.dataset.each ?? ""]?.items));
  return (values) => {
    for (const element of shows) fillShow(element, values[element.dataset.show ?? ""]);
    for (const fill of fills) fill(values);
  };
}
