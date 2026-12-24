import { isJsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";
import type { MessageContext } from "../../cards/message/logic";

type Seed = { author: string; text: string; minutesAgo: number };
type Room = { members: number; recent: Seed[] };

const ROOMS: Record<string, Room> = {
  team: {
    members: 12,
    recent: [
      { author: "Maya Chen", text: "Retro notes are in the team folder. Thanks for a candid round, everyone.", minutesAgo: 175 },
      { author: "Sam Rivera", text: "Lunch order goes in at 11:30. Reply here if you want in.", minutesAgo: 80 },
      { author: "Priya Shah", text: "The launch checklist is down to two open items, both mine.", minutesAgo: 38 },
    ],
  },
  demo: {
    members: 6,
    recent: [
      { author: "Maya Chen", text: "The new onboarding flow is ready to try in the sandbox.", minutesAgo: 45 },
      { author: "Sam Rivera", text: "I’ll walk through it at 2. Drop questions here before the demo.", minutesAgo: 12 },
    ],
  },
  design: {
    members: 7,
    recent: [
      { author: "Dana Ortiz", text: "New empty states are up for review, with the copy in the comments.", minutesAgo: 140 },
      { author: "Maya Chen", text: "Left notes on the onboarding flow. The second step can go.", minutesAgo: 52 },
    ],
  },
  eng: {
    members: 18,
    recent: [
      { author: "Sam Rivera", text: "The staging deploy is green again after the cache fix.", minutesAgo: 210 },
      { author: "Priya Shah", text: "Heads up: the payments migration runs tonight at 9.", minutesAgo: 95 },
      { author: "Dana Lee", text: "Code freeze for the release starts Thursday at noon.", minutesAgo: 20 },
    ],
  },
  launch: {
    members: 9,
    recent: [
      { author: "Dana Lee", text: "Press embargo lifts Monday at 6 am.", minutesAgo: 300 },
      { author: "Priya Shah", text: "The landing page copy is final. Screenshots land tomorrow.", minutesAgo: 64 },
    ],
  },
};

const MINUTE_MS = 60_000;

export function channelContext(query: JsonValue, now: Date): MessageContext | null {
  if (!isJsonObject(query) || typeof query.channel !== "string") return null;
  const room = ROOMS[query.channel];
  if (!room) return null;
  const recent = room.recent.map(({ author, text, minutesAgo }) => ({ author, text, at: new Date(now.getTime() - minutesAgo * MINUTE_MS).toISOString() }));
  return { channel: query.channel, members: room.members, recent };
}
