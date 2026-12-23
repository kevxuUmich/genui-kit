import type { Product, PurchaseContext, PurchaseFields } from "./logic";

const crew: Product = { id: "crew-socks", label: "Crew socks, 6 pairs", detail: "Black cotton", price: 16.99, rating: 4.6, arrives: "2026-12-18" };
const wool: Product = { id: "wool-socks", label: "Wool hiking socks, 6 pairs", detail: "Gray merino", price: 27.99, rating: 4.8, arrives: "2026-12-21" };
const ankle: Product = { id: "ankle-socks", label: "Ankle socks, 6 pairs", detail: "White cotton", price: 12.99, rating: 4.2, arrives: "2026-12-20" };

const context: PurchaseContext = {
  item: "pair of socks",
  today: "2026-12-16",
  usual: { id: "crew-socks", boughtOn: "2026-10-03", price: 15.99 },
  products: [crew, wool, ankle],
};

export const fixture = { fields: { item: "pair of socks", product: crew, quantity: "1" } satisfies PurchaseFields, context };
