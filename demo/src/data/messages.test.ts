import { expect, test } from "vitest";
import { channelQuery, contextFor } from "../../cards/message/logic";
import { channelContext } from "./messages";

const NOW = new Date("2026-12-16T18:00:00.000Z");
const team = { id: "team", label: "#team", detail: "Everyone on the team", value: "team" };

test("a channel's context is its size and its last few messages, oldest first, by the clock given", () => {
  const context = channelContext({ channel: "team" }, NOW);
  expect(context?.channel).toBe("team");
  expect(context?.members).toBeGreaterThan(1);
  const times = context?.recent.map((post) => Date.parse(post.at)) ?? [];
  expect(times.length).toBeGreaterThanOrEqual(2);
  expect([...times].sort((a, b) => a - b)).toEqual(times);
  expect(times.every((time) => time < NOW.getTime())).toBe(true);
});

test("the card draws what the binding answers for the query it asks", () => {
  const fields = { channel: team };
  const context = channelContext(channelQuery(fields), NOW);
  expect(contextFor(fields, context)).toEqual(context);
});

test("an unknown channel, or a query of another shape, has no context", () => {
  expect(channelContext({ channel: "nowhere" }, NOW)).toBeNull();
  expect(channelContext(null, NOW)).toBeNull();
  expect(channelContext({ channel: 3 }, NOW)).toBeNull();
});
