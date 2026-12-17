import { expect, test } from "vitest";
import { approvals, changedText, titleOf, workday } from "./feed-items";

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
});

test("a moved meeting is recorded at the time it was moved to", () => {
  const [move, reply] = approvals(new Date(2026, 11, 16, 9), "America/New_York");
  expect(move && titleOf(move, move.args)).toBe("Move Standup to 10:30");
  expect(move && titleOf(move, { ...move.args, start: { dateTime: "2026-12-16T11:15", timeZone: "America/New_York" } })).toBe("Move Standup to 11:15");
  expect(reply && titleOf(reply, reply.args)).toBe("Reply to Priya Shah");
  expect(reply?.args.to).toEqual([{ id: "priya-shah", label: "Priya Shah", detail: "priya.shah@company.example", value: "priya.shah@company.example" }]);
});
