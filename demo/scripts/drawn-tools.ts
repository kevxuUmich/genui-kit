import type { DrawnTool, DrawnValues, JsonObject } from "@kevinxu-cmd/genui-kit";
import { rooms } from "../src/harness/drawn";
import { listed } from "./drawn-lists";

export type Tried = { tool: DrawnTool; first: DrawnValues; next: DrawnValues; piece?: string };

const text = (description: string): JsonObject => ({ type: "string", description });
const schema = (properties: JsonObject): JsonObject => ({ type: "object", properties });
const image = { type: "string", contentMediaType: "image/svg+xml" };
const picture = (color: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="${color}"/></svg>`)}`;
const line = (kind: string, number: number, code: string) => ({ kind, number, text: code });

const github: Tried = {
  tool: {
    name: "pull_request_review_write",
    app: "GitHub",
    description: "Create and submit a review of a pull request.",
    schema: schema({
      owner: text("Repository owner"),
      repo: text("Repository name"),
      pullNumber: { type: "number", description: "Pull request number" },
      event: { type: "string", enum: ["APPROVE", "REQUEST_CHANGES", "COMMENT"], description: "Review action to perform." },
      body: { type: "string", title: "Comment", description: "Review comment text" },
    }),
    factsSchema: schema({
      title: text("Title"), author: text("Author"), base: text("Base"), head: text("Head"), description: text("Description"),
      files: { type: "array", title: "Files changed", items: schema({
        path: text("Path"), added: { type: "integer" }, removed: { type: "integer" },
        lines: { type: "array", items: schema({ kind: { type: "string", enum: ["add", "remove", "same"] }, number: { type: "integer" }, text: text("Code") }) },
      }) },
    }),
  },
  first: {
    fields: { owner: "acme", repo: "store", pullNumber: 482, event: "APPROVE", body: "" },
    facts: {
      title: "Show an error when the card is declined", author: "noralee", base: "main", head: "declined-card",
      description: "Checkout failed silently when a bank declined a card. It now says so, and keeps what was typed.",
      files: [
        { path: "src/checkout/pay.ts", added: 2, removed: 1, lines: [line("same", 21, "const result = await charge(card);"), line("remove", 22, "if (!result.ok) return;"), line("add", 22, "if (!result.ok) {"), line("add", 23, "  setError(\"Your card was declined.\");")] },
        { path: "src/checkout/pay.test.ts", added: 1, removed: 0, lines: [line("add", 40, "test(\"a declined card shows an error\", declined);")] },
      ],
    },
  },
  next: {
    fields: { owner: "acme", repo: "store", pullNumber: 497, event: "REQUEST_CHANGES", body: "What if the last address was a gift?" },
    facts: { title: "Remember the last shipping address", author: "samp", base: "main", head: "saved-address", description: "The form now starts with the last address they used.", files: [{ path: "src/checkout/address.ts", added: 1, removed: 1, lines: [line("remove", 9, "  return blank;"), line("add", 9, "  return last ?? blank;")] }] },
  },
};

const uber: Tried = {
  tool: {
    name: "request_ride",
    app: "Uber",
    description: "Requests an Uber ride and charges the rider.",
    schema: schema({
      pickup: text("Where the ride starts"),
      dropoff: text("Where the ride ends"),
      ride: { type: "string", oneOf: [{ const: "uberx", title: "UberX", description: "4 seats, 3 min away, $18.40" }, { const: "comfort", title: "Comfort", description: "4 seats, 6 min away, $24.10" }, { const: "xl", title: "UberXL", description: "6 seats, 8 min away, $31.75" }] },
      payment: { type: "string", oneOf: [{ const: "visa", title: "Visa 4242" }, { const: "cash", title: "Uber Cash" }] },
      note: { anyOf: [{ type: "string" }, { type: "null" }], title: "Note to driver" },
    }),
    factsSchema: schema({ arrives: text("Arrives"), price: text("Price") }),
  },
  first: { fields: { pickup: "500 S State St", dropoff: "Detroit Metro Airport, McNamara Terminal", ride: "uberx", payment: "visa", note: "Two suitcases" }, facts: { arrives: "4:52 PM", price: "$18.40" } },
  next: { fields: { pickup: "Union Station, Great Hall entrance", dropoff: "1901 W Madison St", ride: "xl", payment: "cash", note: null }, facts: { arrives: "7:18 PM", price: "$31.75" } },
};

const airbnb: Tried = {
  tool: {
    name: "book_stay",
    app: "Airbnb",
    description: "Books an Airbnb stay and charges the guest.",
    factsSchema: schema({
      photo: image, listing: text("Listing"), rating: text("Rating"),
      price_details: { type: "array", items: schema({ label: text("Label"), amount: text("Amount") }) },
      cancellation: text("Cancellation"), total: text("Total"),
    }),
    schema: schema({ check_in: { type: "string", format: "date", title: "Check-in" }, check_out: { type: "string", format: "date", title: "Checkout" }, guests: { type: "integer" }, message: { type: "string", title: "Message to host" } }),
  },
  first: { fields: { check_in: "2027-01-15", check_out: "2027-01-18", guests: 2, message: "" }, facts: { photo: picture("#b98f68"), listing: "Loft near Eastern Market", rating: "4.92 (118 reviews)", price_details: [{ label: "$142 x 3 nights", amount: "$426" }, { label: "Cleaning fee", amount: "$60" }], cancellation: "Free cancellation until January 10", total: "$486" } },
  next: { fields: { check_in: "2027-02-12", check_out: "2027-02-14", guests: 5, message: "We arrive around 9 PM, is that ok?" }, facts: { photo: picture("#7f9c96"), listing: "Lakeside cabin with a wood stove, 20 minutes from Traverse City", rating: "4.78 (42 reviews)", price_details: [{ label: "$210 x 2 nights", amount: "$420" }, { label: "Weekend discount", amount: "-$40" }], cancellation: "No refund after booking", total: "$380" } },
};

const spotify: Tried = {
  tool: {
    name: "create_playlist",
    app: "Spotify",
    description: "Creates a Spotify playlist and shares it with people.",
    factsSchema: schema({ cover: image, songs: { type: "array", items: schema({ title: text("Title"), artist: text("Artist"), length: text("Length") }) } }),
    schema: schema({ name: text("Playlist name"), description: text("Playlist description"), public: { type: "boolean" }, shared_with: { type: "array", items: { type: "string" } } }),
  },
  first: { fields: { name: "Drive to Denver", description: "Fourteen hours, no skips", public: false, shared_with: ["Sam Patel", "Maya Chen"] }, facts: { cover: picture("#e8743b"), songs: [{ title: "Paper Lanterns", artist: "The Low Hours", length: "3:42" }, { title: "Mile Marker", artist: "June Avery", length: "4:05" }] } },
  next: { fields: { name: "Rainy Sunday", description: "", public: true, shared_with: ["Nora Lee"] }, facts: { cover: picture("#33475b"), songs: [{ title: "Kettle On", artist: "Marlowe", length: "3:11" }] } },
};

export const tried: Tried[] = [
  { ...github, piece: "files" },
  { ...listed.seat, piece: "seats" },
  { ...listed.train, piece: "stops" },
  { ...listed.chat, piece: "messages" },
  uber,
  airbnb,
  spotify,
  rooms,
];
