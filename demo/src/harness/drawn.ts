import type { DrawnTool, DrawnValues, JsonObject } from "@kevinxu-cmd/genui-kit";

const tool: DrawnTool = {
  name: "book_room",
  app: "Acme Rooms",
  description: "Books a meeting room, charges the team and invites people.",
  factsSchema: {
    type: "object",
    properties: {
      cost: { type: "string" },
      agenda: { type: "array", items: { type: "object", properties: { topic: { type: "string" }, minutes: { type: "string" } } } },
    },
  },
  schema: {
    type: "object",
    properties: {
      room: { type: "string", oneOf: [{ const: "maple", title: "Maple", description: "6 seats, small screen" }, { const: "cedar", title: "Cedar", description: "12 seats, big screen" }, { const: "birch", title: "Birch", description: "10 seats, whiteboard" }] },
      day: { type: "string", format: "date" },
      start: { type: "string", format: "time", title: "Starts" },
      hours: { type: "integer" },
      invites: { type: "array", items: { type: "string" } },
      note: { type: "string" },
    },
  },
};
const agenda = (...items: [string, string][]) => items.map(([topic, minutes]) => ({ topic, minutes }));
const first: DrawnValues = { fields: { room: "cedar", day: "2027-01-08", start: "14:00", hours: 1, invites: ["Nora Lee", "Sam Patel", "Maya Chen"], note: "Design review" }, facts: { cost: "$45", agenda: agenda(["What shipped", "10 min"], ["What is next", "35 min"]) } };
const next: DrawnValues = { fields: { room: "maple", day: "2027-01-12", start: "09:30", hours: 2, invites: ["Priya Shah", "Tom Reyes"], note: "" }, facts: { cost: "$40", agenda: agenda(["Budget", "20 min"]) } };

export const rooms = { tool, first, next };

const text = (title: string): JsonObject => ({ type: "string", title });
const listOf = (title: string, properties: JsonObject): JsonObject => ({ type: "array", title, items: { type: "object", properties } });
const kitchen: DrawnTool = {
  name: "plan_dinner",
  app: "Acme Kitchen",
  description: "Books a dinner and orders the food for it.",
  schema: {
    type: "object",
    properties: {
      occasion: text("Occasion"),
      address: text("Address"),
      message: text("Message to the cook"),
      guests: { type: "integer", title: "Guests" },
      day: { type: "string", format: "date", title: "Day" },
      start: { type: "string", format: "time", title: "Starts" },
      menu: { type: "string", title: "Menu", oneOf: [{ const: "garden", title: "Garden", description: "Three courses, no meat" }, { const: "coast", title: "Coast", description: "Four courses, fish and shellfish" }, { const: "farm", title: "Farm", description: "Five courses" }] },
      seating: { type: "string", title: "Seating", enum: ["at_the_long_table", "in_the_garden_room", "on_the_terrace", "by_the_window"] },
      music: { type: "boolean", title: "Live music" },
      invites: { type: "array", title: "Invites", items: { type: "string" } },
    },
  },
  factsSchema: {
    type: "object",
    properties: {
      photo: { ...text("Photo"), contentMediaType: "image/svg+xml" },
      logo: { ...text("Logo"), contentMediaType: "image/svg+xml" },
      place: text("Place"),
      rating: text("Rating"),
      about: text("About"),
      parking: text("Parking"),
      rules: { type: "array", title: "House rules", items: { type: "string" } },
      dishes: listOf("Dishes", { dish: text("Dish"), cook: text("Cook"), minutes: { type: "integer", title: "Minutes" } }),
      wines: listOf("Wines", { wine: text("Wine"), year: { type: "integer", title: "Year" }, region: text("Region"), glass: text("By the glass") }),
      courses: listOf("Courses", { course: text("Course"), steps: listOf("Steps", { kind: { type: "string", title: "Kind", enum: ["prepare", "serve"] }, text: text("Step") }) }),
      total: text("Total"),
    },
  },
};
const picture = (color: string, width: number, height: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(width)} ${String(height)}"><rect width="${String(width)}" height="${String(height)}" fill="${color}"/><circle cx="${String(width / 2)}" cy="${String(height / 2)}" r="${String(height / 4)}" fill="#ffffff" opacity=".35"/></svg>`)}`;

const courses = (...list: [string, ...[string, string][]][]) => list.map(([course, ...steps]) => ({ course, steps: steps.map(([kind, step]) => ({ kind, text: step })) }));
const dinner = {
  tool: kitchen,
  values: {
    fields: { occasion: "Dinner for Nora", address: "500 S State St", message: "Two of us arrive late, so please hold the first course until everyone is seated.", guests: 6, day: "2027-02-12", start: "19:30", menu: "coast", seating: "in_the_garden_room", music: false, invites: ["Nora Lee", "Sam Patel", "Maya Chen"] },
    facts: {
      photo: picture("#b98f68", 640, 400),
      logo: picture("#3d6b57", 96, 96),
      place: "The Long Table, upstairs dining room",
      rating: "4.9 (212 reviews)",
      about: "A quiet room above the kitchen with one table and a fire. The cook comes out between courses and says what is next.",
      parking: "Behind the building",
      rules: ["No candles of your own", "The room closes at midnight"],
      dishes: [{ dish: "Charred leeks", cook: "Ana", minutes: 12 }, { dish: "Halibut with brown butter", cook: "Tom", minutes: 25 }],
      wines: [{ wine: "Chenin Blanc", year: 2023, region: "Loire", glass: "Yes" }, { wine: "Pinot Noir", year: 2021, region: "Willamette Valley", glass: "No" }],
      courses: courses(["First", ["prepare", "Char the leeks"], ["serve", "Serve on warm plates"]]),
      total: "$486",
    },
  } satisfies DrawnValues,
};

export const everything = dinner;
export const later = { tool: kitchen, values: { fields: dinner.values.fields, facts: { ...dinner.values.facts, courses: courses(["Second", ["prepare", "Brown the butter slowly, stirring until it smells of hazelnuts and turns the color of toast"], ["prepare", "Rest the halibut"], ["serve", "Spoon it over"]], ["Dessert", ["serve", "Cut the tart at the table"]]) } } satisfies DrawnValues };

export const access = {
  tool: {
    name: "share",
    description: "Share a file",
    schema: {
      properties: {
        members: { type: "object", additionalProperties: { type: "string" } },
        destination: text("Destination"),
        day: { type: "string", format: "date" },
        role: { enum: [1, "1", null] },
      },
    },
    factsSchema: { properties: { total: { type: "object", properties: { amount: { type: "number" }, currency: text("Currency") } }, notes: text("Notes") } },
  },
  values: {
    fields: { members: { "person@example.test": "viewer" }, destination: "https://images.example.test/test.png", day: "2027-02-30", role: null },
    facts: { total: { amount: 450, currency: "USD" }, notes: "Team" },
  },
};

export function membership(operation: "add" | "remove") {
  const tool: DrawnTool = {
    name: "manage_member",
    description: "Edit membership",
    schema: { properties: {
      member: { type: "object", properties: { add: text("Add"), remove: text("Remove") } },
      account: { enum: ["WORK", "work"] },
      note: text("Note"),
    } },
    factsSchema: { properties: { price: text("Price") } },
  };
  return { tool, values: { fields: { member: { [operation]: "ada@example.test" }, account: "WORK", note: "" }, facts: { price: "$4" } } };
}
