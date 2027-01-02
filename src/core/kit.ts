import { strangeWords, type DrawnField, type DrawnSpec } from "./drawing";
import { isJsonObject, type JsonObject, type JsonValue } from "./json";
import { kitColors, kitLook, within, type KitColors, type KitLook } from "./kit-look";
import { canBeDrawn } from "./piece";

export type KitPart = "title" | "line" | "note" | "box" | "tiles" | "list" | "segments" | "subtitle" | "total" | "row" | "paragraph" | "banner" | "thumb" | "chips" | "lines" | "rows" | "table" | "drawn";
export type KitParts = Record<string, KitPart>;
export type KitLayout = {
  banner: string | null;
  thumb: string | null;
  head: string[];
  rows: { fields: string[]; ruled: boolean }[];
  tabs: { name: string; fields: string[] }[];
  tabsAfter: number;
};
export type KitDesign = { parts: KitParts; look: KitLook; colors: KitColors; layout: KitLayout };
export type DesignAnswer = { parts: Record<string, string>; style: JsonObject; complete: boolean };

const SHARES_A_ROW = new Set<KitPart>(["line", "box", "segments", "chips", "lines"]);
const LONGEST_TAB = 32;
const PARTS: Record<Exclude<DrawnField["kind"], "list"> | "names" | "items", KitPart[]> = {
  text: ["line", "title", "note"],
  number: ["box"],
  date: ["box"],
  time: ["box"],
  choice: ["list", "tiles", "segments"],
  fact: ["row", "title", "subtitle", "total", "paragraph"],
  image: ["banner", "thumb"],
  names: ["chips", "lines"],
  items: ["rows", "table"],
};

export function partsFor(field: DrawnField): KitPart[] {
  const { kind, items } = field;
  if (kind !== "list") return PARTS[kind];
  if (!items) return PARTS.names;
  const plain: KitPart[] = Object.values(items).some((item) => item.items) ? ["rows"] : PARTS.items;
  return canBeDrawn(field) ? [...plain, "drawn"] : plain;
}

function usualPart(field: DrawnField): KitPart {
  const { kind, choices = [], stays } = field;
  if (kind === "fact" && stays) return "total";
  if (kind === "choice" && choices.some(({ detail }) => detail !== "")) return "tiles";
  if (kind === "choice" && choices.length <= 3 && choices.every(({ label }) => label.length <= 12)) return "segments";
  return partsFor(field)[0] ?? "row";
}

export const designKey = (spec: DrawnSpec): string => JSON.stringify({
  ...spec,
  fields: Object.fromEntries(Object.entries(spec.fields).map(([name, field]) => [name, { ...field, choices: usualPart(field) }])),
});

export function kitParts(spec: DrawnSpec, picks: JsonObject): KitParts {
  return Object.fromEntries(Object.entries(spec.fields).map(([name, field]) => {
    const pick = Object.hasOwn(picks, name) ? picks[name] : undefined;
    return [name, partsFor(field).find((part) => part === pick) ?? usualPart(field)];
  }));
}

function oneOfEach(spec: DrawnSpec, parts: KitParts): KitParts {
  const others = (part: KitPart) => Object.keys(parts).filter((name) => parts[name] === part).slice(1);
  const titles = others("title").map((name): [string, KitPart] => [name, spec.fields[name]?.kind === "text" ? "line" : "subtitle"]);
  const banners = others("banner").map((name): [string, KitPart] => [name, "thumb"]);
  return { ...parts, ...Object.fromEntries([...titles, ...banners]) };
}

const listed = (value: JsonValue | undefined): JsonValue[] => (Array.isArray(value) ? value : []);

function taker(names: string[]) {
  const left = new Set(names);
  const take = (asked: JsonValue | undefined, allowed: (name: string) => boolean = () => true): string[] =>
    listed(asked).flatMap((name) => (typeof name === "string" && allowed(name) && left.delete(name) ? [name] : []));
  return { left, take };
}

function tabsOf(spec: DrawnSpec, asked: JsonValue | undefined, { take, left }: ReturnType<typeof taker>): KitLayout["tabs"] {
  const tabs = listed(asked).filter(isJsonObject).flatMap(({ name, fields }) => {
    const inside = take(fields, (field) => spec.fields[field]?.stays === false);
    const [first] = inside;
    if (first === undefined) return [];
    const own = inside.length > 1 && typeof name === "string" && name.trim() !== "" && name.length <= LONGEST_TAB && strangeWords(spec, name).length === 0;
    return [{ name: own ? name : spec.fields[first]?.label ?? first, fields: inside }];
  });
  if (tabs.length > 1) return tabs;
  for (const field of tabs.flatMap(({ fields }) => fields)) left.add(field);
  return [];
}

function split(row: string[], parts: KitParts): string[][] {
  return row.reduce<string[][]>((rows, name) => {
    const last = rows.at(-1);
    const shares = (field: string | undefined) => field !== undefined && SHARES_A_ROW.has(parts[field] ?? "row");
    if (last && shares(name) && shares(last[0])) last.push(name);
    else rows.push([name]);
    return rows;
  }, []);
}

function boxesTogether(names: string[], parts: KitParts): string[][] {
  return names.reduce<string[][]>((rows, name) => {
    const last = rows.at(-1);
    if (last && parts[name] === "box" && parts[last[0] ?? ""] === "box") last.push(name);
    else rows.push([name]);
    return rows;
  }, []);
}

function layoutOf(spec: DrawnSpec, parts: KitParts, style: JsonObject): KitLayout {
  const names = Object.keys(spec.fields);
  const taking = taker(names);
  const only = (part: KitPart) => taking.take(names.filter((name) => parts[name] === part).slice(0, 1))[0] ?? null;
  const banner = only("banner");
  const thumb = only("thumb");
  const opens = (name: string) => thumb !== null || spec.fields[name]?.kind !== "text";
  const head = [...taking.take(names.filter((name) => parts[name] === "title"), opens), ...taking.take(names.filter((name) => parts[name] === "subtitle"))];
  const tabs = tabsOf(spec, style["tabs"], taking);
  const total = (name: string) => parts[name] === "total";
  const ruled = new Set(style["lineAbove"] === undefined ? names.filter(total) : listed(style["lineAbove"]));
  const asked = listed(style["rows"]).map((row) => taking.take(Array.isArray(row) ? row : [row]));
  const closing = asked.findLastIndex((row) => row.some((name) => !total(name)));
  const forgotten = [...taking.left];
  const rows = [...asked.slice(0, closing + 1), ...boxesTogether(forgotten.filter((name) => !total(name)), parts), ...asked.slice(closing + 1), forgotten.filter(total)].flatMap((row) => split(row, parts)).map((fields) => ({ fields, ruled: fields.some((name) => ruled.has(name)) }));
  return { banner, thumb, head, rows, tabs, tabsAfter: Math.round(within(style["tabsAfterRow"], 0, rows.length, rows.length)) };
}

export function kitDesign(spec: DrawnSpec, answer: { parts?: JsonObject; style?: JsonValue } = {}, own: Partial<KitLook> = {}): KitDesign {
  const parts = oneOfEach(spec, kitParts(spec, answer.parts ?? {}));
  const look = kitLook(answer.style, own);
  return { parts, look, colors: kitColors(look), layout: layoutOf(spec, parts, isJsonObject(answer.style) ? answer.style : {}) };
}
