import type { Candidate } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import { channelQuery, contextFor, dayOf, describe, initials, membersText, messageEffects, postLabel, timeOf, type MessageContext } from "./logic";

const channel = (name: string): Candidate => ({ id: name, label: `#${name}`, detail: "", value: name });
const team = channel("team");
const design = channel("design");
const teamContext: MessageContext = { channel: "team", members: 12, recent: [{ author: "Maya Chen", text: "Retro notes are up.", at: "2026-12-15T17:12:00.000Z" }] };

test("the context is asked for the channel once one is set", () => {
  expect(channelQuery({})).toBeNull();
  expect(channelQuery({ channel: "team" })).toBeNull();
  expect(channelQuery({ channel: team, message: "hi" })).toEqual({ channel: "team" });
});

test("a context for another channel, or of another shape, is not drawn", () => {
  expect(contextFor({ channel: team }, teamContext)).toEqual(teamContext);
  expect(contextFor({ channel: design }, teamContext)).toBeNull();
  expect(contextFor({}, teamContext)).toBeNull();
  expect(contextFor({ channel: team }, undefined)).toBeNull();
  expect(contextFor({ channel: team }, { channel: "team", members: "12", recent: [] })).toBeNull();
  expect(contextFor({ channel: team }, { channel: "team", members: 12, recent: [{ author: "Maya Chen" }] })).toBeNull();
});

test("a channel's size reads as people", () => {
  expect(membersText(1)).toBe("1 member");
  expect(membersText(12)).toBe("12 members");
});

test("a message's time is read in the person's own clock", () => {
  expect(timeOf("2026-12-15T17:12:00.000Z", "en-US", "UTC")).toBe("5:12 PM");
  expect(timeOf("2026-12-15T17:12:00.000Z", "en-US", "America/Los_Angeles")).toBe("9:12 AM");
  expect(timeOf("not a time", "en-US", "UTC")).toBe("");
});

test("a new channel is announced, and typing is not", () => {
  expect(describe({ channel: design }, { channel: team })).toBe("Posting in #design");
  expect(describe({ message: "Standup is at 10:30" }, { message: "Standup" })).toBe("");
});

test("an author's initials", () => {
  expect(initials("Maya Chen")).toBe("MC");
  expect(initials("You")).toBe("Y");
});

test("the day a channel's recent messages fall on reads as a date divider", () => {
  expect(dayOf("2026-12-15T17:12:00.000Z", "en-US", "UTC")).toBe("Tuesday, December 15");
  expect(dayOf("not a time", "en-US", "UTC")).toBe("");
});

test("the new post is named by where it goes", () => {
  expect(postLabel({ channel: team })).toBe("Message #team");
  expect(postLabel({})).toBe("New message");
});

test("a message reaches its channel", () => {
  expect(messageEffects({ channel: team })).toEqual({ reaches: [{ id: "team", label: "#team" }] });
});
