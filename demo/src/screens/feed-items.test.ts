import { expect, test } from "vitest";
import { eventEffects } from "../../cards/event/logic";
import { approvals, changedText, doneTitle, titleOf, workday } from "./feed-items";

test("the move lands on today, or on Monday at a weekend", () => {
  expect(workday(new Date(2026, 11, 16, 9))).toBe("2026-12-16");
  expect(workday(new Date(2026, 11, 19, 9))).toBe("2026-12-21");
  expect(workday(new Date(2026, 11, 20, 23))).toBe("2026-12-21");
  expect(workday(new Date(2026, 11, 31, 9))).toBe("2026-12-31");
});

test("what the person changed reads as one sentence, the time once for its start and end", () => {
  const change = (field: string) => ({ field, before: null, after: null });
  expect(changedText([])).toBeNull();
  expect(changedText([change("body")])).toBe("You changed the message.");
  expect(changedText([change("start"), change("end")])).toBe("You changed the time.");
  expect(changedText([change("to"), change("subject"), change("body")])).toBe("You changed the recipients, the subject and the message.");
  expect(changedText([change("start"), change("end")], " and approved it")).toBe("You changed the time and approved it.");
});

test("a finished approval is named in the past tense, and any other title is left alone", () => {
  expect(approvals(new Date(2026, 11, 16, 9), "America/New_York").map(({ heading }) => doneTitle(heading))).toEqual(["Reviewed Sam Rivera's pull request", "Moved Standup to 10:30", "Reordered Crew socks, 6 pairs", "Replied to Priya Shah"]);
  expect(doneTitle("Send an email")).toBe("Send an email");
});

test("the reorder stops on the store's price, and the move names the guests its card shows", () => {
  const [, move, reorder] = approvals(new Date(2026, 11, 16, 9), "America/New_York");
  expect(reorder?.reasons).toEqual([{ kind: "money", money: { amount: 16.99, currency: "USD" } }, { kind: "irreversible" }]);
  expect(move && eventEffects(move.args)).toEqual({ reaches: [{ id: "maya-chen", label: "Maya Chen" }, { id: "priya-shah", label: "Priya Shah" }] });
});

test("a moved meeting is recorded at the time it was moved to", () => {
  const [, move, reorder, reply] = approvals(new Date(2026, 11, 16, 9), "America/New_York");
  expect(move && titleOf(move, move.args)).toBe("Move Standup to 10:30");
  expect(move && titleOf(move, { ...move.args, start: { dateTime: "2026-12-16T11:15", timeZone: "America/New_York" } })).toBe("Move Standup to 11:15");
  expect(reorder && titleOf(reorder, reorder.args)).toBe("Reorder Crew socks, 6 pairs");
  expect(reorder && titleOf(reorder, { ...reorder.args, product: { id: "wool-socks", label: "Wool hiking socks, 6 pairs" } })).toBe("Reorder Wool hiking socks, 6 pairs");
  expect(reply && titleOf(reply, reply.args)).toBe("Reply to Priya Shah");
  expect(reply?.args.to).toEqual([{ id: "priya-shah", label: "Priya Shah", detail: "priya.shah@company.example", value: "priya.shah@company.example" }]);
});
