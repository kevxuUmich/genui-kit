import { pullCandidate, type Pull, type ReviewContext, type ReviewFields } from "./logic";

const invites = `@@ -1,7 +1,12 @@
 import { invite } from "./mail";
+import { takeInvites } from "./limit";
 
 export async function sendInvites(request: Request, user: User) {
   const { emails } = await request.json();
+  const allowed = await takeInvites(user.id, emails.length);
+  if (!allowed.ok) {
+    return Response.json({ error: "Too many invites. Try again in an hour." }, { status: 429 });
+  }
   await Promise.all(emails.map((email) => invite(email, user)));
-  return Response.json({ sent: emails.length });
+  return Response.json({ sent: emails.length, left: allowed.left });
 }`;

const limit = `@@ -0,0 +1,9 @@
+import { counter } from "./store";
+
+const HOURLY = 20;
+const HOUR_MS = 3_600_000;
+
+export async function takeInvites(userId: string, count: number) {
+  const used = await counter.add(\`invites:\${userId}\`, count, HOUR_MS);
+  return { ok: used <= HOURLY, left: Math.max(0, HOURLY - used) };
+}`;

const invitesTest = `@@ -18,4 +18,10 @@ describe("sendInvites")
   expect(await response.json()).toMatchObject({ sent: 2 });
 });
 
+test("stops a person at 20 invites an hour", async () => {
+  await sendInvites(requestWith(20), sam);
+  const response = await sendInvites(requestWith(1), sam);
+  expect(response.status).toBe(429);
+});
+
 test("needs a signed-in person", async () => {`;

const description = `Anyone can send invites as fast as they can click. Last week one account sent 4,000 in an hour, and our mail provider paused us.

This caps each person at 20 invites an hour. Over the limit, the endpoint answers \`429\`, sends nothing, and the dialog says why:

![The Invite people dialog with the message: Too many invites. Try again in an hour.](invite-limit)

## How to test

1. Send 20 invites from the People page.
2. Send one more. It is refused with the message above.`;

export const inviteLimit: Pull = {
  id: "company/api#482",
  owner: "company",
  repo: "api",
  number: 482,
  title: "Rate limit the invite endpoint",
  author: { id: "sam-rivera", label: "Sam Rivera", login: "sam-rivera" },
  base: "main",
  branch: "limit-invites",
  commits: 2,
  head: "9c1f2ab",
  opened: "2 hours ago",
  description,
  files: [
    { filename: "api/invites.ts", additions: 6, deletions: 1, patch: invites },
    { filename: "api/limit.ts", additions: 9, deletions: 0, patch: limit },
    { filename: "api/invites.test.ts", additions: 6, deletions: 0, patch: invitesTest },
  ],
};

const context: ReviewContext = { pull: inviteLimit };

export const fixture = { fields: { pull: pullCandidate(inviteLimit), verdict: "Approve" } satisfies ReviewFields, context };
