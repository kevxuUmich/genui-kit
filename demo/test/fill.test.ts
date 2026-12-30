import { fileURLToPath } from "node:url";
import type { Writer } from "@kevinxu-cmd/genui-kit/server";
import { expect, test } from "vitest";
import { readFillCases, runFill } from "../../src/cli/fill-eval";
import cases from "../genui.fill.json" with { type: "json" };
import config from "../src/genui.config";

type Output = { entities?: Record<string, string[]>; texts?: Record<string, string> };

const synthetic: Record<string, Output> = {
  "calculate 18% of 245": {},
  "venmo Alex $35 for dinner": {},
  "buy $100 of Apple on Robinhood": {},
  "buy a pair of socks from Amazon": {},
  "get a desk lamp from Amazon": {},
  "email maya the q3 deck": { entities: { to: ["maya"], attachment: ["the q3 deck"] }, texts: { subject: "Q3 Deck" } },
  "email Nora the roadmap": { entities: { to: ["Nora"], attachment: ["the roadmap"] } },
  "email Nora Ortiz and Maya the offsite agenda": { entities: { to: ["Nora Ortiz", "Maya"], attachment: ["offsite agenda"] } },
  "email Zed about the launch": { entities: { to: ["Zed"] } },
  "email Priya the notes": { entities: { to: ["Priya"], attachment: ["the notes"] } },
  'email Sam with subject "Status" and body "Do not merge yet"': { entities: { to: ["Sam"] }, texts: { subject: "Status", body: "Do not merge yet." } },
  "tell the team standup moved to 10:30": { entities: { channel: ["the team"] }, texts: { message: "Standup moved to 10:30." } },
  "post in #eng: Deploy is green": { entities: { channel: ["#eng"] }, texts: { message: "Deploy is green." } },
  "tell design the mocks are ready": { entities: { channel: ["design"] }, texts: { message: "the mocks are ready" } },
  "post in #missing: The office is closed": { entities: { channel: ["#missing"] }, texts: { message: "The office is closed" } },
  "post in #launch: Do not publish yet": { entities: { channel: ["#launch"] }, texts: { message: "Do not publish yet" } },
  "post a message in #team": { entities: { channel: ["team"] } },
  "lunch with sam friday at noon": { entities: { guests: ["sam"] }, texts: { title: "Lunch with Sam" } },
  "book a 30 minute call with Maya tomorrow at 9 am": { entities: { guests: ["Maya"] } },
  "coffee with Nora tomorrow at 9 am": { entities: { guests: ["Nora"] } },
  "schedule maintenance from 11 pm to 1 am tomorrow": {},
  "schedule a meeting with Sam and Priya tomorrow at 2 for 90 minutes": { entities: { guests: ["Sam", "Priya"] } },
  "book a call with Maya": { entities: { guests: ["Maya"] } },
  "out dec 21 through jan 1 for the holidays": { texts: { note: "holidays" } },
  "taking tomorrow off": {},
  "I'll be out tomorrow": {},
  "out from January 3 to January 6": {},
  "taking today off for a family emergency": { texts: { note: "Family emergency" } },
  "request time off for travel": { texts: { note: "Travel" } },
  "priya should fix the login redirect, high priority": { entities: { assignee: ["priya"] }, texts: { title: "Fix the login redirect" } },
  "Nora should fix the sign-in loop ASAP": { entities: { assignee: ["Nora"] } },
  "file a bug for the missing icon, low priority": {},
  "assign the broken export button to Nora Lee, P1": { entities: { assignee: ["Nora Lee"] } },
  'new ticket titled "Broken reset link" with description "It expires immediately"': { texts: { title: "Broken reset link", description: "It expires immediately." } },
  "Zed should fix the checkout blocker": { entities: { assignee: ["Zed"] } },
  "approve the rate limit PR": { entities: { pull: ["rate limit PR"] } },
  "request changes on Nora's login redirect PR: \"Please add a test for Safari\"": { entities: { pull: ["Nora's login redirect PR"] } },
  "review sam's PR": { entities: { pull: ["sam's PR"] } },
};

test("synthetic writer outputs exercise the real fill route, parsers, choices and field scoring offline", async () => {
  expect(Object.keys(synthetic).sort()).toEqual(cases.map(({ text }) => text).sort());
  const writer: Writer = {
    entities: async ({ text }) => synthetic[text]?.entities ?? {},
    texts: async ({ text }) => synthetic[text]?.texts ?? {},
  };
  const output: string[] = [];
  const path = fileURLToPath(new URL("../genui.fill.json", import.meta.url));
  const failed = await runFill(config, await readFillCases(path, config), writer, (line) => output.push(line));
  expect(failed, output.filter((line) => /\bmiss\b/u.test(line)).join("\n")).toBe(false);
  expect(output.at(-1)).toContain("100%");
});

test("the fill cases exercise every configured field and resolve dates against an explicit clock", () => {
  for (const [action, spec] of Object.entries(config.actions)) {
    const group = cases.filter((item) => item.action === action);
    const checked = new Set(group.flatMap((item) => Object.keys(item.expect)));
    expect([...checked].sort(), action).toEqual(Object.keys(spec.fields).sort());
    if (action === "create_event" || action === "request_time_off") {
      for (const item of group) expect(item, item.text).toHaveProperty("now");
    }
  }
});
