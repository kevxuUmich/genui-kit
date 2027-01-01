import { describe, expect, test } from "vitest";
import { drawnSpec, kitDesign, kitParts, type DrawnField, type DrawnSpec, type JsonObject } from "../../src/core";
import { ratio } from "../../src/core/kit-look";

const object = (properties: JsonObject): JsonObject => ({ type: "object", properties });
const image = { type: "string", contentMediaType: "image/png" };
const tool = {
  factsSchema: object({ photo: image, place: {}, reviews: { type: "array", items: object({ label: {}, stars: {} }) } }),
  name: "book_stay",
  app: "Acme Stays",
  description: "Books a stay.",
  schema: object({
    room: { type: "string", oneOf: [{ const: "a", title: "Attic", description: "Small" }, { const: "b", title: "Barn", description: "Big" }] },
    day: { type: "string", format: "date" },
    nights: { type: "integer" },
    note: { type: "string" },
  }),
};
const facts: JsonObject = { photo: "https://x.test/a.png", place: "Loft", rating: "4.9", total: "$90", rules: "No smoking", reviews: [{ label: "Clean", stars: 5 }], people: ["Nora"] };
const spec: DrawnSpec = drawnSpec(tool, { fields: { room: "a", day: "2027-01-08", nights: 2, note: "" }, facts });
const names = Object.keys(spec.fields).sort();
const design = (style: JsonObject = {}, parts: JsonObject = {}, own = {}) => kitDesign(spec, { parts, style }, own);
const placed = ({ layout: { banner, thumb, head, rows, tabs } }: ReturnType<typeof design>) =>
  [banner, thumb, ...head, ...rows.flatMap(({ fields }) => fields), ...tabs.flatMap(({ fields }) => fields)].filter((name) => name !== null).sort();
const one = (field: Partial<DrawnField>) => kitParts({ ...spec, fields: { x: { label: "X", kind: "fact", stays: false, ...field } } }, {})["x"];

describe("parts", () => {
  test("with no model, every field gets the usual part for what it is", () => {
    expect(kitParts(spec, {})).toEqual({ photo: "banner", place: "row", rating: "row", total: "total", rules: "row", reviews: "rows", people: "chips", room: "tiles", day: "box", nights: "box", note: "line" });
    const choices = (...labels: string[]) => labels.map((label) => ({ id: label, label, detail: "" }));
    expect(one({ kind: "choice", choices: choices("Yes", "No") })).toBe("segments");
    expect(one({ kind: "choice", choices: choices("Everyone in the company", "No") })).toBe("list");
    expect(one({ kind: "choice", choices: choices("A", "B", "C", "D") })).toBe("list");
  });

  test("a pick that does not fit the field is replaced, and one for no field is dropped", () => {
    const parts = kitParts(spec, { place: "title", rating: "tiles", day: "banner", note: 7, reviews: "table", ghost: "row" });
    expect(parts).toMatchObject({ place: "title", rating: "row", day: "box", note: "line", reviews: "table" });
    expect(parts).not.toHaveProperty("ghost");
  });

  test("items that hold a list of their own never go in a table", () => {
    const nested = { path: { label: "Path" }, lines: { label: "Lines", items: { text: { label: "Text" } } } };
    expect(kitParts({ ...spec, fields: { x: { label: "X", kind: "list", stays: false, items: nested } } }, { x: "table" })).toEqual({ x: "rows" });
  });

  test("only a background list of items can be drawn, and never without being picked", () => {
    const sent = drawnSpec({ ...tool, schema: object({ seats: { type: "array", items: object({ id: { type: "string" } }) } }) }, { fields: { seats: [{ id: "A" }] }, facts });
    const all = Object.fromEntries(Object.keys(sent.fields).map((name) => [name, "drawn"]));
    expect(kitParts(sent, all)).toMatchObject({ reviews: "drawn", seats: "rows", people: "chips", total: "total" });
    expect(Object.values(kitParts(sent, {}))).not.toContain("drawn");
  });
});

describe("layout", () => {
  const answers: [string, unknown][] = [
    ["nothing", undefined],
    ["text", "rows"],
    ["an empty answer", {}],
    ["the wrong shapes", { rows: { a: 1 }, lineAbove: "total", tabs: "none", tabsAfterRow: "2" }],
    ["fields that do not exist, and one twice", { rows: [["place", "ghost"], ["place", "total"], [null, 4]], tabs: [{ name: "Rules", fields: ["rules", "ghost"] }, { name: "Reviews", fields: ["reviews", "rules"] }] }],
    ["everything in tabs", { tabs: [{ name: "Room", fields: names }, { name: "Note", fields: names }] }],
    ["half a tab", { tabs: [null, { name: 4 }, { fields: "rules" }] }],
  ];
  test.each(answers)("every field is on the card once when the model answers with %s", (_, style) => {
    for (const parts of [{}, { photo: "thumb", place: "title", rating: "subtitle", note: "title" }]) {
      expect(placed(kitDesign(spec, { parts, style: style as JsonObject }))).toEqual(names);
    }
  });

  test("an argument, a price or a list of names is never in a tab", () => {
    const { layout } = design({ tabs: [{ name: "Rules", fields: ["rules", "total", "people", "note"] }, { name: "Reviews", fields: ["reviews"] }] });
    expect(layout.tabs).toEqual([{ name: "Rules", fields: ["rules"] }, { name: "Reviews", fields: ["reviews"] }]);
  });

  test("one tab alone is no tab, and a tab may use only the tool's own words", () => {
    expect(design({ tabs: [{ name: "Rules", fields: ["rules"] }] }).layout.tabs).toEqual([]);
    const { tabs } = design({ tabs: [{ name: "Best deal", fields: ["rules", "rating"] }, { name: "Price details", fields: ["reviews", "place"] }] }).layout;
    expect(tabs.map(({ name }) => name)).toEqual(["Rules", "Price details"]);
  });

  test("a tab with one field is named after it, so no label is lost", () => {
    const { tabs } = design({ tabs: [{ name: "Details", fields: ["rules"] }, { name: "Overview", fields: ["reviews"] }] }).layout;
    expect(tabs.map(({ name }) => name)).toEqual(["Rules", "Reviews"]);
  });

  test("a field the model forgot goes above a total that closes the card, and last when none does", () => {
    const orderOf = (...asked: string[]) => design({ rows: asked.map((name) => [name]) }, { photo: "thumb" }).layout.rows.flatMap(({ fields }) => fields);
    expect(orderOf("day", "note", "total").slice(0, 3)).toEqual(["day", "note", "place"]);
    expect(orderOf("day", "note", "total").at(-1)).toBe("total");
    expect(orderOf("total", "day").slice(0, 3)).toEqual(["total", "day", "place"]);
    expect(orderOf("total").at(-1)).toBe("total");
  });

  test("with no model, the total closes the card under a line", () => {
    expect(design().layout.rows.at(-1)).toEqual({ fields: ["total"], ruled: true });
    expect(design({ rows: [["day"]] }).layout.rows.at(-1)?.fields).toEqual(["total"]);
    expect(design({ lineAbove: [] }).layout.rows.at(-1)).toEqual({ fields: ["total"], ruled: false });
  });

  test("a card has one wide picture, and the next one is small beside the title", () => {
    const two = drawnSpec({ ...tool, factsSchema: object({ photo: image, logo: image, map: image }) }, { fields: {}, facts: { photo: "https://x.test/a.png", logo: "https://x.test/b.png", map: "https://x.test/c.png" } });
    const { parts, layout } = kitDesign(two);
    expect([parts["photo"], parts["logo"], parts["map"]]).toEqual(["banner", "thumb", "thumb"]);
    expect(layout).toMatchObject({ banner: "photo", thumb: "logo" });
  });

  test("dates, times and numbers the model forgot share a row", () => {
    expect(design().layout.rows.map(({ fields }) => fields)).toContainEqual(["day", "nights"]);
  });

  test("the title and its quiet lines open the card, title first", () => {
    const { layout } = design({ rows: [["total"], ["rating"], ["place"]] }, { place: "title", rating: "subtitle", photo: "thumb" });
    expect(layout).toMatchObject({ banner: null, thumb: "photo", head: ["place", "rating"] });
    expect(layout.rows.at(-1)?.fields).toEqual(["total"]);
  });

  test("only the first title stays large", () => {
    expect(design({}, { place: "title", rating: "title" }).parts).toMatchObject({ place: "title", rating: "subtitle" });
  });

  test("short fields share a row, wide ones get their own, and a line marks a new part", () => {
    const { layout } = design({ rows: [["day", "nights", "room", "note"]], lineAbove: ["total", "ghost"], tabsAfterRow: 99 });
    expect(layout.rows.slice(0, 3).map(({ fields }) => fields)).toEqual([["day", "nights"], ["room"], ["note"]]);
    expect(layout.rows.filter(({ ruled }) => ruled)).toEqual([{ fields: ["total"], ruled: true }]);
    expect(layout.tabsAfter).toBe(layout.rows.length);
  });
});

describe("look", () => {
  const hues = ["#000000", "#ffffff", "#808080", "#ff385c", "#1db954", "#0d1117", "#ffee00", "#777777"];
  test("text is readable on what is behind it, whatever colors come back", () => {
    for (const background of hues) for (const accent of hues) for (const field of hues) {
      const { colors } = design({ background, accent, field, text: background, quiet: accent, line: background });
      const pairs = [[colors.text, colors.ground], [colors.quiet, colors.ground], [colors.onField, colors.field], [colors.quietOnField, colors.field], [colors.onAccent, colors.accent], [colors.onTint, colors.tint], [colors.quietOnTint, colors.tint], [colors.mark, colors.ground]] as const;
      for (const [ink, ground] of pairs) expect(ratio(ink, ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      expect(colors.line).not.toBe(colors.ground);
    }
  });

  test("a good color is left as it is", () => {
    expect(design({ background: "#0d1117", text: "#f0f6fc", quiet: "#9198a1", accent: "#238636" }).colors).toMatchObject({ ground: "#0d1117", text: "#f0f6fc", quiet: "#9198a1", accent: "#238636", dark: true });
  });

  test("sizes stay inside their limits, and what cannot be read becomes neutral", () => {
    expect(design({ radius: 900, gap: -4, titleSize: 200, titleWeight: 10 }).look).toMatchObject({ radius: 28, gap: 8, titleSize: 32, titleWeight: 400 });
    const neutral = design().look;
    expect(design({ background: "url(x)", accent: 5, radius: "big", gap: null, font: "Comic Sans", labels: "under", capitals: "yes", chosen: "glow" }).look).toEqual(neutral);
    expect(design({ font: "constructor" }).look).toEqual(neutral);
    expect(neutral).toMatchObject({ background: "#ffffff", labels: "above", chosen: "outline", options: "stack" });
  });

  test("the app's own look wins over the model's, and its text is kept readable too", () => {
    const { look, colors } = design({ background: "#000000", accent: "#00ff00", radius: 0, font: "mono" }, {}, { background: "#fff", accent: "#5b21b6", font: "Inter, sans-serif", quiet: "#eeeeee", radius: undefined });
    expect(look).toMatchObject({ background: "#ffffff", accent: "#5b21b6", font: "Inter, sans-serif", radius: 0 });
    expect(ratio(colors.quiet, colors.ground)).toBeGreaterThanOrEqual(4.5);
  });
});

test("structured prices and pinned facts are never drawn or put behind tabs", () => {
  const price = { type: "object", properties: { amount: {}, currency: {} } };
  const quote = { type: "array", items: object({ value: {} }) };
  const factsSchema = object({ total: price, quote, fees: quote, invoices: { type: "array", items: price }, notes: {}, info: {} });
  const priced = drawnSpec({ ...tool, factsSchema, pinnedFacts: ["quote"] }, { fields: {}, facts: { total: { amount: 450, currency: "USD" } } });
  const protectedNames = ["total", "quote", "fees", "invoices"];
  const parts = Object.fromEntries(protectedNames.map((name) => [name, "drawn"]));
  const style = { tabs: [{ fields: ["notes"] }, { fields: ["info", ...protectedNames] }] };
  const card = kitDesign(priced, { parts, style });
  expect(Object.values(card.parts)).not.toContain("drawn");
  expect(card.layout.tabs.flatMap(({ fields }) => fields)).toEqual(["notes", "info"]);
});
