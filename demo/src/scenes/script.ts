import type { JsonObject } from "@kevinxu-cmd/genui-kit";
import { calculation } from "../../cards/calculator/logic.ts";
import { EXAMPLES, type Example } from "../screens/phrases.ts";
import { characters } from "./player.ts";

export type Pace = { source: "seeded" | "recorded"; recordedAt: string | null; texts: Record<string, number[]> };
export type SceneStep = { type: "type"; text: string; pace?: "quick" } | { type: "wait"; ms: number } | { type: "key"; key: "Enter" }
  | { type: "select"; example: Example } | { type: "edit"; fields: JsonObject }
  | { type: "pick"; field: string; label: string } | { type: "confirm" } | { type: "approve"; item: string };
export type SceneId = "chat" | "home";

const EMAIL = "email dana the q3 deck and say I'll walk through it friday";
const POST = "tell the team standup moved to 10:30";

export const SCENE_MESSAGES = [EMAIL, POST];

export const SCENE_TEXTS = SCENE_MESSAGES.flatMap((message) => characters(message).map((_, i, all) => all.slice(0, i + 1).join("")));

export const CHAT_SCENE: SceneStep[] = [
  { type: "wait", ms: 700 },
  { type: "type", text: EMAIL },
  { type: "wait", ms: 800 },
  { type: "key", key: "Enter" },
  { type: "wait", ms: 1800 },
  { type: "pick", field: "to", label: "Dana Lee" },
  { type: "wait", ms: 1200 },
  { type: "confirm" },
  { type: "wait", ms: 3400 },
];

export const HOME_SCENE: SceneStep[] = [
  { type: "wait", ms: 1200 },
  { type: "approve", item: "move" },
  { type: "wait", ms: 1600 },
  { type: "type", text: POST },
  { type: "wait", ms: 800 },
  { type: "key", key: "Enter" },
  { type: "wait", ms: 2000 },
  { type: "confirm" },
  { type: "wait", ms: 3400 },
];

function review(action: Exclude<Example["action"], "calculate">): SceneStep[] {
  switch (action) {
    case "send_money": return [{ type: "edit", fields: { note: "Friday dinner" } }];
    case "trade_stocks": return [{ type: "edit", fields: { unit: "shares", quantity: "0.5" } }];
    case "buy_product": return [{ type: "edit", fields: { quantity: "2" } }];
    case "send_email": return [{ type: "pick", field: "to", label: "Dana Lee" }];
    case "create_issue": return [{ type: "pick", field: "assignee", label: "Dana Lee" }];
    default: return [];
  }
}

function quickAction(example: Example): SceneStep[] {
  const { action } = example;
  const ask: SceneStep[] = [
    { type: "wait", ms: 500 },
    { type: "select", example },
    { type: "type", text: example.text, pace: "quick" },
    { type: "wait", ms: 1300 },
  ];
  if (action === "calculate") {
    return [...ask, { type: "edit", fields: calculation("245 + 18% × 245") }, { type: "wait", ms: 1800 }, { type: "key", key: "Enter" }, { type: "wait", ms: 2400 }];
  }
  return [
    ...ask,
    { type: "key", key: "Enter" },
    { type: "wait", ms: 1600 },
    ...review(action),
    { type: "wait", ms: 1800 },
    { type: "confirm" },
    { type: "wait", ms: 2400 },
  ];
}

const start = EXAMPLES.findIndex(({ action }) => action === "calculate");
const examples = [...EXAMPLES.slice(start), ...EXAMPLES.slice(0, start)];
const rotations = {
  chat: [CHAT_SCENE, ...examples.filter(({ action }) => action !== "send_email").map(quickAction)],
  home: [HOME_SCENE, ...examples.filter(({ action }) => action !== "post_message").map(quickAction)],
} as const;

export function sceneAt(id: SceneId, round: number): SceneStep[] {
  const rotation = rotations[id];
  return rotation[round % rotation.length] ?? rotation[0];
}
