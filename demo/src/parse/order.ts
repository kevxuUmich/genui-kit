import type { Draft, ParseContext } from "@kevinxu-cmd/genui-kit";
import { readPurchase } from "../../cards/amazon/logic";
import { packSize, usualProduct } from "../data/products";

const IN_PACKS = /\b(?:packs|box(?:es)?|\d+[\s-]?pack)\b/iu;

export function readOrder(text: string, ctx: ParseContext) {
  const { item, quantity: count } = readPurchase(text);
  const units = IN_PACKS.test(item) ? 1 : packSize(item) ?? 1;
  return {
    item,
    quantity: count === null ? null : String(Math.ceil(Number(count) / units)),
    product: usualProduct(item, ctx.now, ctx.timeZone),
  };
}

export function draftOrder(text: string, ctx: ParseContext): Draft {
  const order = readOrder(text, ctx);
  return { fields: packSize(order.item) === null ? {} : order };
}
