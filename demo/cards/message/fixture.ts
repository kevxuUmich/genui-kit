import type { MessageContext, MessageFields } from "./logic";

export const fixture: { fields: MessageFields; context: MessageContext | undefined } = {
  fields: {
    channel: { id: "team", label: "#team", detail: "Everyone on the team", value: "team" },
    message: "Heads up: standup has moved to 10:30.",
  },
  context: {
    channel: "team",
    members: 12,
    recent: [
      { author: "Maya Chen", text: "Retro notes are in the team folder. Thanks for a candid round, everyone.", at: "2026-12-15T16:05:00.000Z" },
      { author: "Sam Rivera", text: "Lunch order goes in at 11:30. Reply here if you want in.", at: "2026-12-15T17:40:00.000Z" },
      { author: "Priya Shah", text: "The launch checklist is down to two open items, both mine.", at: "2026-12-15T18:22:00.000Z" },
    ],
  },
};
