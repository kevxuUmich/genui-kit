import { isJsonObject, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";
import { RunNotStartedError } from "@kevinxu-cmd/genui-kit/server";
import { inviteLimit } from "../../cards/pull-request/fixture";
import { pullCandidate, pullOf, verdictOf, type Pull, type ReviewContext } from "../../cards/pull-request/logic";

const exportJob: Pull = {
  id: "company/api#485",
  owner: "company",
  repo: "api",
  number: 485,
  title: "Delete the old export job",
  author: { id: "sam-rivera", label: "Sam Rivera", login: "sam-rivera" },
  base: "main",
  branch: "delete-export-job",
  commits: 1,
  head: "4be20c7",
  opened: "35 minutes ago",
  description: `Nobody has opened a nightly export since the new reports shipped in October.

This deletes the job and its schedule. The files it already made **stay where they are**.`,
  files: [
    {
      filename: "jobs/export.ts",
      additions: 0,
      deletions: 8,
      patch: `@@ -1,8 +0,0 @@
-import { rows } from "./store";
-import { upload } from "./files";
-
-export async function exportNightly() {
-  const all = await rows("invoices");
-  const csv = all.map((row) => row.join(",")).join("\\n");
-  await upload("exports/invoices.csv", csv);
-}`,
    },
    {
      filename: "jobs/schedule.yml",
      additions: 0,
      deletions: 4,
      patch: `@@ -6,10 +6,6 @@ jobs:
   reminders:
     cron: "0 9 * * 1-5"
     run: jobs/reminders.ts
-  export:
-    cron: "0 2 * * *"
-    run: jobs/export.ts
-    timeout: 10m
   cleanup:
     cron: "30 3 * * 0"
     run: jobs/cleanup.ts`,
    },
  ],
};

const loginRedirect: Pull = {
  id: "company/web#479",
  owner: "company",
  repo: "web",
  number: 479,
  title: "Fix the login redirect on Safari",
  author: { id: "nora-lee", label: "Nora Lee", login: "nora-lee" },
  base: "main",
  branch: "safari-redirect",
  commits: 3,
  head: "a83d15e",
  opened: "yesterday",
  description: `Safari kept the login page in its history, so Back sent people to it again.

The redirect now **replaces** the login page, and follows only addresses on our own site.

## How to test

- Sign in on Safari and press Back.
- Open \`/login?next=https://example.com\` and check that it goes home.`,
  files: [
    {
      filename: "login/redirect.ts",
      additions: 2,
      deletions: 1,
      patch: `@@ -1,6 +1,7 @@
 const HOME = "/";
 
 export function goAfterLogin(url: URL): void {
   const next = url.searchParams.get("next") ?? HOME;
-  window.location.href = next;
+  const ours = new URL(next, url.origin).origin === url.origin;
+  window.location.replace(ours ? next : HOME);
 }`,
    },
    { filename: "login/safari-history.png", additions: 0, deletions: 0, patch: null },
    {
      filename: "docs/login.md",
      additions: 2,
      deletions: 0,
      patch: `@@ -5,3 +5,5 @@
 ## After signing in
 
 People land on the page they came from.
+
+Addresses on another site are ignored.`,
    },
  ],
};

export const pulls: Pull[] = [exportJob, inviteLimit, loginRedirect];

export function reviewContext(query: JsonValue): ReviewContext | null {
  if (!isJsonObject(query)) return null;
  if (query.pull === null) return { waiting: pulls.map(pullCandidate) };
  const pull = pulls.find(({ id }) => id === query.pull);
  return pull ? { pull } : null;
}

export function submitReview(fields: JsonObject): JsonObject {
  const pull = pulls.find(({ id }) => id === pullOf(fields)?.id);
  if (!pull || !verdictOf(fields, pull)) throw new RunNotStartedError("The review is for an older version, or cannot be read.");
  return { sent: false, action: "review_pull_request", tool: "github_review_pull_request", arguments: fields };
}
