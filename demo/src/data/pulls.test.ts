import { RunNotStartedError } from "@kevinxu-cmd/genui-kit/server";
import { expect, test } from "vitest";
import { linesOf } from "../../cards/pull-request/diff";
import { openPull, pullCandidate, waitingIn } from "../../cards/pull-request/logic";
import { blocksOf } from "../../cards/pull-request/prose";
import { createLocal } from "../local-route";
import { lookups } from "../lookups";
import { pulls, reviewContext, submitReview } from "./pulls";

const found = async (query: string) => (await lookups.pull(query)).map(({ id }) => id);
const [exportJob, inviteLimit, loginRedirect] = pulls;
if (!exportJob || !inviteLimit || !loginRedirect) throw new Error("Three pull requests wait for a review.");
const review = { pull: pullCandidate(inviteLimit), verdict: "Approve" };

test("every sample counts its lines the way its patches do", () => {
  for (const { filename, additions, deletions, patch } of pulls.flatMap(({ files }) => files)) {
    const lines = linesOf(patch ?? "@@ -0,0 +0,0 @@");
    const count = (...kinds: string[]) => lines.filter(({ kind }) => kinds.includes(kind)).length;
    expect([count("added"), count("removed")], filename).toEqual([additions, deletions]);
    const [, before = "", after = ""] = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/u.exec(patch ?? "@@ -0,0 +0,0 @@") ?? [];
    expect([count("same", "removed"), count("same", "added")], filename).toEqual([Number(before), Number(after)]);
  }
  expect(pulls.every(({ description }) => blocksOf(description).length > 1)).toBe(true);
});

test("a pull request is found by its author, title or number, and two matches are both offered", async () => {
  for (const query of ["sam's rate limit PR", "482", "#482", "PR 482", "the rate limit pull request"]) expect(await found(query), query).toEqual(["company/api#482"]);
  expect(await found("sam's PR")).toEqual(["company/api#485", "company/api#482"]);
  expect(await found("nora's login PR")).toEqual(["company/web#479"]);
  for (const query of ["PR", "the PR", "pull request"]) expect(await found(query), query).toEqual(pulls.map(({ id }) => id));
  for (const query of ["priya's PR", ""]) expect(await found(query), query).toEqual([]);
});

test("the card gets the pull request it asks for, or the ones waiting", () => {
  expect(openPull(review, reviewContext({ pull: inviteLimit.id }) ?? undefined)).toEqual(inviteLimit);
  expect(waitingIn({}, reviewContext({ pull: null }) ?? undefined)).toEqual(pulls.map(pullCandidate));
  expect(reviewContext({ pull: "company/api#1" })).toBeNull();
  expect(reviewContext(null)).toBeNull();
});

test("a review of an older version, or one that says nothing, is refused before it starts", () => {
  expect(submitReview(review)).toMatchObject({ sent: false, arguments: review });
  const older = { ...review, pull: pullCandidate({ ...inviteLimit, head: "0000000" }) };
  for (const fields of [older, { ...review, verdict: "Merge" }, { ...review, pull: pullCandidate({ ...inviteLimit, id: "company/api#1" }) }]) {
    expect(() => submitReview(fields)).toThrow(RunNotStartedError);
  }
});

test("an agent's review always waits for the person, and the server wants the comment GitHub wants", async () => {
  const { transport, callAsAgent } = createLocal();
  const options = { signal: new AbortController().signal, messageId: "m1", timeZone: "UTC" };
  const run = (fields: typeof review & { comment?: string }, key: string) => transport.run({ action: "review_pull_request", fields, key, text: "approve 482" }, options);
  expect(await callAsAgent("github_review_pull_request", review)).toMatchObject({ status: "ask", reasons: [{ kind: "always_asks" }, { kind: "social", reaches: [{ id: "sam-rivera" }] }, { kind: "irreversible" }] });
  const limit = { action: "review_pull_request", to: [{ id: "sam-rivera", label: "Sam Rivera" }], item: null, money: null, times: 10, days: 30 };
  await expect(transport.grant(limit, options)).rejects.toMatchObject({ status: 400 });
  expect(await run(review, "review-1")).toMatchObject({ ok: true });
  await expect(run({ ...review, verdict: "Request changes" }, "review-2")).rejects.toMatchObject({ status: 400 });
  expect(await run({ ...review, verdict: "Request changes", comment: "Count failed invites too." }, "review-3")).toMatchObject({ ok: true });
  expect(await run({ ...review, pull: pullCandidate({ ...inviteLimit, head: "0000000" }) }, "review-4")).toEqual({ ok: false, error: "The action did not run." });
});
