import { expect, test } from "vitest";
import { fixture, inviteLimit } from "./fixture";
import { choosing, confirm, describe, isStale, needsComment, openPull, pullCandidate, readReview, reviewEffects, reviewQuery, verdictOf, waitingIn, type ReviewContext } from "./logic";

const pushed = { ...inviteLimit, head: "e07d441" };
const { fields, context } = fixture;
const newer: ReviewContext = { pull: pushed };

test.each([
  ["approve the rate limit PR", "Approve"],
  ["approve \"Rate limit the invite endpoint\", please", "Approve"],
  ["please approve 482", "Approve"],
  ["Can you approve the invite endpoint PR?", "Approve"],
  ["look at nora's PR and approve it", "Approve"],
  ["request changes on 482, please", "Request changes"],
  ["look at nora's PR, the login one, and request changes", "Request changes"],
  ["leave a comment on the export PR", "Comment"],
  ["comment on 485 asking about the schedule", "Comment"],
])("'%s' asks for %s", (text, verdict) => {
  expect(readReview(text)).toEqual({ verdict });
});

test.each([
  ["request changes on 482, it should count failed invites too", "Request changes", "It should count failed invites too"],
  ["request changes on nora's PR: \"Please add a test, for Safari\"", "Request changes", "Please add a test, for Safari"],
  ["approve 482 saying nice work, sam", "Approve", "Nice work, sam"],
  ["comment “Can this go?” on the export PR", "Comment", "Can this go?"],
  ["leave a comment on 485, saying that the job can go", "Comment", "The job can go"],
])("the comment in '%s' is the person's own words", (text, verdict, comment) => {
  expect(readReview(text)).toEqual({ verdict, comment });
});

test.each([
  "don't approve sam's PR", "do not approve 482", "should I approve this PR?", "who approved 482", "approve it once the tests pass",
  "approve sam's PR if nora is happy", "approve 482 but ask for a test", "review sam's PR", "get the PR approved", "is it approved",
])("'%s' chooses nothing", (text) => {
  expect(readReview(text)).toEqual({});
});

test("a comment is needed once changes are requested or a comment is chosen", () => {
  expect(needsComment({ verdict: "Request changes" })).toBe(true);
  expect(needsComment({ verdict: "Comment" })).toBe(true);
  expect(needsComment({ verdict: "Approve" })).toBe(false);
  expect(needsComment({})).toBe(false);
});

test("the card asks for one pull request, for the waiting ones, or for nothing while two match", () => {
  expect(reviewQuery(fields)).toEqual({ pull: "company/api#482" });
  expect(reviewQuery({ verdict: "Approve" })).toEqual({ pull: null });
  expect(reviewQuery({ pull: null })).toBeNull();
});

test("only the answer to the question asked is shown", () => {
  const waiting: ReviewContext = { waiting: [pullCandidate(inviteLimit)] };
  expect(openPull(fields, context)).toEqual(inviteLimit);
  expect(openPull(fields, { pull: { ...inviteLimit, id: "company/api#485" } })).toBeNull();
  expect(openPull({}, context)).toBeNull();
  expect(openPull(fields, { pull: { ...inviteLimit, files: [{ filename: 1 }] } })).toBeNull();
  expect(waitingIn({}, waiting)).toEqual(waiting.waiting);
  expect(waitingIn(fields, waiting)).toBeNull();
  expect(waitingIn({ pull: null }, waiting)).toBeNull();
  expect(waitingIn({}, { waiting: ["482"] })).toBeNull();
});

test("a review of an older version is no choice until the person makes it again", () => {
  expect(isStale(fields, inviteLimit)).toBe(false);
  expect(isStale(fields, null)).toBe(false);
  expect(isStale(fields, pushed)).toBe(true);
  expect(verdictOf(fields, inviteLimit)).toBe("Approve");
  expect(verdictOf(fields, pushed)).toBeNull();
  expect(choosing("Approve", fields, inviteLimit)).toEqual({ verdict: "Approve" });
  const again = { ...fields, ...choosing("Approve", fields, pushed) };
  expect(again.pull).toEqual(pullCandidate(pushed));
  expect(verdictOf(again, pushed)).toBe("Approve");
});

test("a pull request with no commit named is treated as an older version", () => {
  expect(isStale({ ...fields, pull: { ...fields.pull, value: null } }, inviteLimit)).toBe(true);
});

test("the button says what will happen, and waits for a choice", () => {
  expect(confirm(fields, context)).toEqual({ label: "Approve", ready: true });
  expect(confirm({ ...fields, verdict: "Request changes" }, context)).toEqual({ label: "Request changes", ready: true });
  expect(confirm({ pull: fields.pull }, context)).toEqual({ label: "Submit review", ready: false });
  expect(confirm({ ...fields, verdict: "Merge" }, context)).toEqual({ label: "Submit review", ready: false });
  expect(confirm(fields, newer)).toEqual({ label: "Submit review", ready: false });
  expect(confirm(fields)).toEqual({ label: "Approve", ready: true });
});

test("a review reaches the author, and one that cannot be read has no effects to judge", () => {
  expect(reviewEffects(fields)).toEqual({ reaches: [{ id: "sam-rivera", label: "Sam Rivera" }] });
  expect(() => reviewEffects({ ...fields, verdict: "Merge" })).toThrow();
  expect(() => reviewEffects({ verdict: "Approve" })).toThrow();
  expect(() => reviewEffects({ ...fields, pull: { ...fields.pull, value: "482" } })).toThrow();
});

test("an edit is said aloud once, with what is still needed", () => {
  expect(describe({ verdict: "Approve" }, fields)).toBe("Approve chosen.");
  expect(describe({ verdict: "Request changes" }, fields)).toBe("Request changes chosen. Write a comment to continue.");
  expect(describe({ verdict: "Comment" }, { ...fields, comment: "Nice" })).toBe("Comment chosen.");
  expect(describe({ pull: fields.pull }, {})).toBe("Rate limit the invite endpoint is open.");
  expect(describe({ comment: "Nice" }, fields)).toBe("");
});
