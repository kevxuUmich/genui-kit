import { characters } from "./player.ts";

export type Pace = { source: "seeded" | "recorded"; recordedAt: string | null; texts: Record<string, number[]> };
export type SceneStep = { type: "type"; text: string } | { type: "wait"; ms: number } | { type: "key"; key: "Enter" }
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
