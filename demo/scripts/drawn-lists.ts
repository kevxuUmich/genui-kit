import type { DrawnTool, DrawnValues, JsonObject } from "@kevinxu-cmd/genui-kit";

type Listed = { tool: DrawnTool; first: DrawnValues; next: DrawnValues };

const text = (title: string): JsonObject => ({ type: "string", title });
const states = (title: string, ...names: string[]): JsonObject => ({ type: "string", title, enum: names });
const listOf = (title: string, properties: JsonObject): JsonObject => ({ type: "array", title, items: { type: "object", properties } });
const object = (properties: JsonObject): JsonObject => ({ type: "object", properties });

const row = (number: number, open: string) => ({ number, seats: Array.from(open, (letter, index) => ({ id: "ABCDEF".charAt(index), state: { o: "open", x: "taken", y: "yours" }[letter] ?? "open" })) });
const seat: Listed = {
  tool: {
    name: "change_seat",
    app: "Delta",
    description: "Moves the passenger to another seat on a Delta flight.",
    schema: object({ seat: text("New seat") }),
    factsSchema: object({ flight: text("Flight"), seats: listOf("Seats", { number: { type: "integer", title: "Row" }, seats: listOf("Seats", { id: text("Seat"), state: states("State", "open", "taken", "yours") }) }) }),
  },
  first: { fields: { seat: "15D" }, facts: { flight: "DL 1482 to Denver", seats: [row(14, "oxxoox"), row(15, "xxoyoo"), row(16, "ooxxxo")] } },
  next: { fields: { seat: "22A" }, facts: { flight: "DL 209 to Atlanta", seats: [row(21, "xxxxox"), row(22, "yoxxoo"), row(23, "oooxxx"), row(24, "xoxoxo")] } },
};

const stop = (state: string, station: string, time: string, track: string) => ({ state, station, time, track });
const train: Listed = {
  tool: {
    name: "change_train",
    app: "Amtrak",
    description: "Moves the traveler to a different Amtrak train.",
    schema: object({ train: text("New train") }),
    factsSchema: object({ stops: listOf("Stops", { state: states("State", "passed", "next", "ahead"), station: text("Station"), time: text("Time"), track: text("Track") }) }),
  },
  first: { fields: { train: "Wolverine 353" }, facts: { stops: [stop("passed", "Detroit", "2:05 PM", "1"), stop("next", "Ann Arbor", "3:02 PM", "2"), stop("ahead", "Kalamazoo", "4:47 PM", "1"), stop("ahead", "Chicago Union Station", "6:30 PM", "14")] } },
  next: { fields: { train: "Lake Shore Limited 49" }, facts: { stops: [stop("passed", "New York Moynihan Train Hall", "3:40 PM", "7"), stop("passed", "Albany-Rensselaer", "6:15 PM", "3"), stop("next", "Schenectady", "7:31 PM", "1"), stop("ahead", "Buffalo-Depew", "11:59 PM", "2")] } },
};

const said = (from: string, name: string, words: string, time: string) => ({ from, name, text: words, time });
const chat: Listed = {
  tool: {
    name: "send_reply",
    app: "WhatsApp",
    description: "Sends a WhatsApp reply in a chat.",
    schema: object({ reply: text("Reply") }),
    factsSchema: object({ messages: listOf("Messages", { from: states("From", "them", "me"), name: text("Name"), text: text("Message"), time: text("Time") }) }),
  },
  first: { fields: { reply: "Yes, 7 works" }, facts: { messages: [said("them", "Nora Lee", "Are we still on for dinner?", "5:12 PM"), said("me", "You", "I think so", "5:14 PM"), said("them", "Nora Lee", "Is 7 ok? I can book the place by the river, the one with the long tables outside", "5:15 PM")] } },
  next: { fields: { reply: "On my way" }, facts: { messages: [said("me", "You", "Running ten minutes late, sorry", "8:50 AM"), said("them", "Sam Patel", "No rush", "8:51 AM"), said("them", "Sam Patel", "https://maps.example/a-very-long-address-that-has-no-spaces-in-it-at-all", "8:52 AM")] } },
};

export const listed = { seat, train, chat };
