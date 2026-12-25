import { isJsonObject, words, type Effects, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";
import { purchaseEffects, type Product, type PurchaseContext } from "../../cards/amazon/logic";
import { floatingNow } from "../parse/times";

const packSizes = { socks: 6, "AA batteries battery": 24, "phone chargers": 1, "desk lamps": 1 };

type Listing = Omit<Product, "arrives"> & { shelf: keyof typeof packSizes; days: number };

const listings: Listing[] = [
  { shelf: "socks", id: "crew-socks", label: "Crew socks, 6 pairs", detail: "Black cotton", price: 16.99, rating: 4.6, days: 2 },
  { shelf: "socks", id: "wool-socks", label: "Wool hiking socks, 6 pairs", detail: "Gray merino", price: 27.99, rating: 4.8, days: 5 },
  { shelf: "socks", id: "ankle-socks", label: "Ankle socks, 6 pairs", detail: "White cotton", price: 12.99, rating: 4.2, days: 4 },
  { shelf: "AA batteries battery", id: "alkaline-aa", label: "Alkaline AA batteries, 24 pack", detail: "Long shelf life", price: 13.49, rating: 4.7, days: 1 },
  { shelf: "AA batteries battery", id: "value-aa", label: "Value AA batteries, 24 pack", detail: "Everyday use", price: 9.99, rating: 4.3, days: 2 },
  { shelf: "AA batteries battery", id: "lithium-aa", label: "Lithium AA batteries, 24 pack", detail: "High-drain devices", price: 34.99, rating: 4.8, days: 3 },
  { shelf: "phone chargers", id: "wall-charger", label: "20W USB-C phone charger", detail: "Wall plug, cable included", price: 15.99, rating: 4.5, days: 1 },
  { shelf: "phone chargers", id: "dual-charger", label: "40W dual phone charger", detail: "Two USB-C ports", price: 22.99, rating: 4.7, days: 3 },
  { shelf: "phone chargers", id: "compact-charger", label: "20W compact phone charger", detail: "Folding plug", price: 11.99, rating: 4.3, days: 2 },
  { shelf: "desk lamps", id: "clamp-lamp", label: "Clamp desk lamp", detail: "Clips to the desk edge", price: 24.99, rating: 4.4, days: 1 },
  { shelf: "desk lamps", id: "led-lamp", label: "LED desk lamp", detail: "Three brightness levels", price: 19.99, rating: 4.2, days: 2 },
  { shelf: "desk lamps", id: "wood-lamp", label: "Wood desk lamp", detail: "Oak base, linen shade", price: 38.0, rating: 4.8, days: 5 },
];

const bought = [
  { id: "crew-socks", daysAgo: 74, price: 15.99 },
  { id: "alkaline-aa", daysAgo: 40, price: 13.49 },
];

const LOOKING_AROUND = words("new different other alternative alternatives");
const IGNORED = [...LOOKING_AROUND, ...words("a an the my our some of more another usual same again pack packs box boxes to for from on at via using show me please")];

const startsIgnored = (word: string): boolean => [...IGNORED, "amazon"].some((ignored) => ignored.startsWith(word));

const wantedIn = (item: string): string[] => words(item).filter((word, i, all) => !IGNORED.includes(word) && !(i === all.length - 1 && startsIgnored(word)));

const matches = (item: string, { shelf, label, detail }: Listing): boolean => {
  const wanted = wantedIn(item);
  const known = words(`${shelf} ${label} ${detail}`);
  return wanted.length > 0 && wanted.every((word) => known.some((have) => have.startsWith(word)));
};

const dayOf = (today: string, offset: number): string => {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};

const today = (now: Date, timeZone: string): string => floatingNow({ now, timeZone, locale: "en-US" }).toISOString().slice(0, 10);

const listed = ({ id, label, detail, price, rating, days }: Listing, date: string): Product => ({ id, label, detail, price, rating, arrives: dayOf(date, days) });

export function purchaseContext(query: JsonValue, now: Date, timeZone: string): PurchaseContext | null {
  if (!isJsonObject(query) || typeof query.item !== "string") return null;
  const { item } = query;
  const date = today(now, timeZone);
  const last = bought.find(({ id }) => listings.some((listing) => listing.id === id && matches(item, listing)));
  return {
    item,
    today: date,
    usual: last ? { id: last.id, boughtOn: dayOf(date, -last.daysAgo), price: last.price } : null,
    products: listings.filter((listing) => matches(item, listing)).map((listing) => listed(listing, date)),
  };
}

export function storeEffects(fields: JsonObject, now: Date, timeZone: string): Effects {
  const { product } = fields;
  const listing = listings.find(({ id }) => isJsonObject(product) && product.id === id);
  if (!listing) throw new Error("The store does not sell this product.");
  return purchaseEffects({ ...fields, product: listed(listing, today(now, timeZone)) });
}

export function packSize(item: string): number | null {
  const listing = listings.find((one) => matches(item, one));
  return listing ? packSizes[listing.shelf] : null;
}

export function usualProduct(item: string, now: Date, timeZone: string): Product | null {
  if (words(item).some((word) => LOOKING_AROUND.includes(word))) return null;
  const context = purchaseContext({ item }, now, timeZone);
  return context?.products.find(({ id }) => id === context.usual?.id) ?? null;
}
