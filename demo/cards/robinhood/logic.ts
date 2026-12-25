import type { Effects, JsonObject, JsonValue } from "@kevinxu-cmd/genui-kit";

export type TradeFields = { side?: JsonValue; symbol?: JsonValue; quantity?: JsonValue; unit?: JsonValue };

export const stocks = [
  { symbol: "AAPL", name: "Apple", price: 200 },
  { symbol: "TSLA", name: "Tesla", price: 248.5 },
  { symbol: "NVDA", name: "Nvidia", price: 142.25 },
  { symbol: "MSFT", name: "Microsoft", price: 415 },
  { symbol: "AMZN", name: "Amazon", price: 212.5 },
  { symbol: "GOOGL", name: "Alphabet", price: 165 },
];

export function quantityOf(value: string, unit: string): string | null {
  const pattern = unit === "shares" ? /^(?:\d{1,7}(?:\.\d{0,6})?|\.\d{1,6})$/u : /^(?:\d{1,9}(?:\.\d{0,2})?|\.\d{1,2})$/u;
  return pattern.test(value) && Number(value) > 0 ? value : null;
}

export function estimate(fields: TradeFields): string {
  const stock = stocks.find(({ symbol }) => symbol === fields.symbol);
  const { quantity, unit } = fields;
  if (!stock || typeof quantity !== "string" || typeof unit !== "string" || !quantityOf(quantity, unit)) return "";
  if (unit === "shares") return `$${(Number(quantity) * stock.price).toFixed(2)}`;
  return (Number(quantity) / stock.price).toLocaleString("en-US", { maximumFractionDigits: 6 });
}

export function tradeEffects({ symbol, unit, quantity }: JsonObject): Effects {
  const stock = stocks.find((one) => one.symbol === symbol);
  if (!stock || typeof unit !== "string" || typeof quantity !== "string" || quantityOf(quantity, unit) === null) throw new Error("The order cannot be read.");
  const amount = Number(quantity) * (unit === "shares" ? stock.price : 1);
  return { money: { amount: Math.round(amount * 100) / 100, currency: "USD" }, item: { id: stock.symbol, label: stock.name } };
}

const counts = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

export function readTrade(text: string): TradeFields {
  const words = text.toLowerCase().replace(/\bgoogle\b/gu, "alphabet").split(/[^a-z]+/u);
  const matches = stocks.filter(({ symbol, name }) => words.includes(symbol.toLowerCase()) || words.includes(name.toLowerCase()));
  const side = words.includes("buy") || words.includes("invest") ? "Buy" : "";
  const request = text.replace(/\b(buy|sell)\s+([a-z]+)\s+shares?\b/giu, (match: string, side: string, word: string) => {
    const count = counts.indexOf(word.toLowerCase());
    return count === -1 ? match : `${side} ${String(count + 1)} shares`;
  });
  const numbers = [...request.matchAll(/(?:^|\s)(\$?)(\d[\d,.]*|\.\d+)(?=\s|$)/gu)];
  const raw = numbers.length === 1 ? numbers[0]?.[2] ?? "" : "";
  const quantity = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/u.test(raw) ? raw.replaceAll(",", "") : raw;
  const dollars = numbers[0]?.[1] === "$" || /\b(?:dollars?|usd)\b/iu.test(text);
  const unit = dollars ? "dollars" : "shares";
  return {
    side: words.includes("sell") ? (side ? "" : "Sell") : side,
    symbol: matches.length === 1 ? matches[0]?.symbol ?? "" : "",
    unit,
    quantity: dollars && /\bshares?\b/iu.test(text) ? null : quantityOf(quantity, unit),
  };
}

export function describe(patch: JsonObject): string {
  if (typeof patch.side === "string") return `${patch.side} order`;
  if (typeof patch.unit === "string") return `Enter the amount in ${patch.unit}`;
  return "";
}
