import { isJsonObject, type Effects, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";

export type Product = { id: string; label: string; detail: string; price: number; rating: number; arrives: string };
export type PurchaseFields = { item?: JsonValue; product?: JsonValue; quantity?: JsonValue };
export type PurchaseContext = { item: string; today: string; usual: { id: string; boughtOn: string; price: number } | null; products: Product[] };

const OPTIONS = 3;
const DAY = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/u;
const DOLLARS = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });
const MONTH_DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const FULL_DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export const itemOf = (fields: JsonObject): string => (typeof fields.item === "string" ? fields.item : "");

export function purchaseQuery(fields: JsonObject): JsonValue | null {
  const item = itemOf(fields).trim();
  return item === "" ? null : { item };
}

export const quantityOf = (value: string): string | null => (/^[1-9]\d{0,2}$/u.test(value) ? value : null);

function isDay(value: JsonValue | undefined): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const day = new Date(value);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

const isProduct = (value: JsonValue | undefined): value is Product =>
  isJsonObject(value) && [value.id, value.label, value.detail].every((text) => typeof text === "string") && typeof value.price === "number" && typeof value.rating === "number" && isDay(value.arrives);

const isUsual = (value: JsonValue | undefined): value is PurchaseContext["usual"] =>
  value === null || (isJsonObject(value) && typeof value.id === "string" && isDay(value.boughtOn) && typeof value.price === "number");

const isPurchaseContext = (value: JsonValue | undefined): value is PurchaseContext =>
  isJsonObject(value) && typeof value.item === "string" && isDay(value.today) && isUsual(value.usual) && Array.isArray(value.products) && value.products.every(isProduct);

export const productOf = (fields: JsonObject): Product | null => (isProduct(fields.product) ? fields.product : null);

export function unreadableProduct({ product }: JsonObject): string | null {
  if (product === undefined || product === null || isProduct(product)) return null;
  const name = isJsonObject(product) ? product.label : product;
  return typeof name === "string" && name.trim() !== "" ? name : "Unknown product";
}

export const contextFor = (context: JsonValue | undefined): PurchaseContext | null => (isPurchaseContext(context) ? context : null);

export function emptyText(fields: JsonObject, context: PurchaseContext | null): string {
  if (context) return context.products.length === 0 ? `No match for “${context.item}”. Try another item.` : "";
  return itemOf(fields).trim() === "" || productOf(fields) ? "" : "No options yet.";
}

export function optionsFor(product: Product | null, context: PurchaseContext | null): Product[] {
  const known = (context?.products ?? []).map((option) => (option.id === product?.id ? product : option));
  const isLast = ({ id }: Product) => id === context?.usual?.id;
  const ranked = [...known.filter(isLast), ...known.filter((option) => !isLast(option))];
  const shown = ranked.slice(0, OPTIONS);
  return product === null || shown.includes(product) ? shown : [product, ...ranked.filter((option) => option !== product)].slice(0, OPTIONS);
}

export function tagsOf(product: Product, options: Product[], context: PurchaseContext | null): string[] {
  const listed = new Set(context?.products.map(({ id }) => id));
  const rivals = options.filter(({ id }) => id !== product.id && listed.has(id));
  const wins = (beats: (rival: Product) => boolean) => listed.has(product.id) && rivals.length > 0 && rivals.every(beats);
  return [
    ...(context?.usual?.id === product.id ? ["Your usual"] : []),
    ...(wins((rival) => product.price < rival.price) ? ["Cheapest"] : []),
    ...(wins((rival) => product.rating > rival.rating) ? ["Top rated"] : []),
    ...(wins((rival) => product.arrives < rival.arrives) ? ["Fastest"] : []),
  ];
}

export const dollars = (amount: number): string => DOLLARS.format(amount);

export function dayText(date: string, today: string | undefined): string {
  const day = new Date(date);
  if (today === undefined) return MONTH_DAY.format(day);
  const away = (Date.parse(date) - Date.parse(today)) / DAY;
  if (away === 0) return "Today";
  if (away === 1) return "Tomorrow";
  if (away > 1 && away < 7) return WEEKDAY.format(day);
  return (date.slice(0, 4) === today.slice(0, 4) ? MONTH_DAY : FULL_DATE).format(day);
}

export function dayInSentence(date: string, today: string | undefined): string {
  const day = dayText(date, today);
  return day === "Today" || day === "Tomorrow" ? day.toLowerCase() : day;
}

function priceChange(from: number, to: number): string {
  if (dollars(from) === dollars(to)) return "same price";
  return to > from ? `up ${dollars(to - from)}` : `down ${dollars(from - to)}`;
}

export function factList(product: Product, context: PurchaseContext | null): string[] {
  const usual = context?.usual?.id === product.id ? context.usual : null;
  const arrives = `Arrives ${dayInSentence(product.arrives, context?.today)}`;
  const price = dollars(product.price);
  if (!usual) return [price, arrives];
  return [`Bought ${dayInSentence(usual.boughtOn, context?.today)}`, `${price}, ${priceChange(usual.price, product.price)}`, arrives];
}

export function totalOf(product: Product | null, quantity: JsonValue | undefined): string {
  return product && typeof quantity === "string" && quantityOf(quantity) ? dollars(product.price * Number(quantity)) : "-";
}

export function purchaseEffects(fields: JsonObject): Effects {
  const product = productOf(fields);
  const { quantity } = fields;
  if (!product || typeof quantity !== "string" || quantityOf(quantity) === null) throw new Error("The order cannot be read.");
  return { item: { id: product.id, label: product.label }, money: { amount: Math.round(product.price * Number(quantity) * 100) / 100, currency: "USD" } };
}

const counts = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const counted = new RegExp(`^(?:(an?|the|some|${counts.join("|")}|-?\\d[\\d.,]*)(?:\\s+|$))?(.*)$`, "isu");

export function readPurchase(text: string): { item: string; quantity: string | null } {
  const request = text.trim()
    .replace(/[.!?]+$/u, "")
    .replace(/\s+please$/iu, "")
    .replace(/\s+(?:from|on|at|via|using) amazon(?:\.com)?\b/iu, "")
    .replace(/^(?:(?:can|could|will|would) you\s+)?(?:please\s+)?(?:buy|order|reorder|get|purchase)\b\s*(?:me\s+)?/iu, "");
  const [, said = "", item = ""] = counted.exec(request) ?? [];
  const count = /\d/u.test(said) ? said : String(Math.max(1, counts.indexOf(said.toLowerCase()) + 1));
  return { item: /^(?:product|something|anything)$/iu.test(item) ? "" : item, quantity: quantityOf(count) };
}

export function describe(patch: JsonObject, fields: JsonObject): string {
  if (patch.quantity === null) return "Enter a whole number from 1 to 999.";
  if (patch.product === null) return fields.product ? "Product cleared. Choose one to continue." : "";
  if (patch.item !== undefined) return "";
  const after = { ...fields, ...patch };
  const total = totalOf(productOf(after), after.quantity);
  return total === "-" ? "" : `Total ${total}`;
}
