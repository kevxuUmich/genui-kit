# Retrying an action without repeating its effect

Suppose the mail provider accepts an email just before the browser loses its connection.
The user sees a timeout, but the email may already be on its way.
Reuse the original request key through every retry, including calls to the provider.

## What the kit does

### In the browser

The composer reuses the key and locks submitted fields while the outcome is uncertain.
If a click and form submission arrive together, only the first starts a request.
After an edit, wait for the updated card and use its current handlers.
An older callback may refer to a draft the user has since changed or a request that now needs a status check.

Switching organizations or users clears the draft and discards late responses.
A request already at the provider can still complete.
Scope custom correction stores to the signed-in user.
The default browser store preserves older keys except when an organization or user ID contains a colon, which could have caused two users to share a key.

### On the server

The handler scopes keys to the authenticated organization and user.
Matching requests in progress share one execution.
The handler caches the 1,000 most recently used successful or uncertain outcomes.
Reusing a cached key with a different action, message or set of fields returns HTTP 409 with `key_conflict`.

This cache lives in memory.
A restart, an eviction or a request to another handler can bypass it.
Protect the write at its destination as well.

### In your run binding

| What the binding knows | What to do |
|---|---|
| The destination accepted the request | Return a stable JSON receipt such as `{ id }`. |
| No effect started | Throw `RunNotStartedError` from `@kevinxu-cmd/genui-kit/server` to permit another attempt. |
| The destination might have accepted it | Throw an ordinary error. The kit reports `may_have_run` and keeps the outcome. |

A thrown HTTP 408 or 5xx response from the run binding is also uncertain.
A binding can throw HTTP 409 to signal a conflicting key, which the handler reports as `key_conflict`.

## Reconcile an uncertain submission

After an uncertain result, the composer's next confirmation sends the original request with `checkOnly: true`.
Custom transports must preserve this field and the response's `mayHaveRun` flag.
This is a status check even on a fresh server.
The handler checks authorization and the submitted fields, then returns a known success or calls `reconcile[action](fields, ctx)`.
Concurrent checks for the same payload share one lookup.
An ordinary replay against a handler that remembers an uncertain outcome also takes this path.
An unmarked request arriving at a fresh handler can execute, so keep the destination write idempotent.

| Read-only lookup result | What happens next |
|---|---|
| `{ status: "succeeded", result }` | The kit caches and returns the matching JSON receipt and attempts to record it. |
| `{ status: "unknown" }` | The submission stays locked. The next check can look again. |
| `{ status: "not_run" }` | The kit returns `mayHaveRun: false`. A separate confirmation can now execute the action. |

Verify the destination account, user, organization, key and payload before returning a receipt.
Use `not_run` only when the original operation cannot still finish.
A missing row, an HTTP 404, a timeout or an unavailable lookup can all mean `unknown`.
If no lookup is configured and the handler lacks a receipt, check the destination manually.
Dismissing the card and starting again creates a new submission.

## Retry an agent's call

`createGate` runs an agent's call with the key it is given, and passes it to `run` as `ctx.key`.
Use the tool call's own id, and send the same one on every retry.
A key has 8 to 64 characters.

The gate and the handler each remember keys on their own.
When a call stops, the person's confirm runs it through the handler.
Give the agent that result, and do not call the gate again for the same call.
Submit the confirmed run with the key the gate was given.
If something does call the gate again, only a destination write keyed by `ctx.key` prevents a second effect.

A run inside a limit is counted before it starts, so two agents at once cannot pass the limit.

| What happened to the run | Does it count against the limit |
|---|---|
| It succeeded | Yes, once for each key |
| It may have run | Yes, until a lookup answers `not_run` |
| It did not run | No, the gate calls `release` |
| It was undone | Yes |

The `undo` binding receives the key of the run it undoes.
Store the key with the effect, find the effect by it, and check the person as you would for a retry.
Make a second undo of the same key succeed without doing anything, because the first reply can be lost too.
If the action cannot be put back any more, throw, and the answer tells the person to check.

## Keep conversation records consistent

A run through the gate has no message, so its entry has an empty `text`.

If `record` throws, the successful result is still returned.
A matching retry on the same handler tries to save the original entry again, including its original timestamp.
There is no background retry.
Another handler can also recover the receipt and call `record`, so use a unique constraint on the scoped key.
For guaranteed history even when the client never retries, save the history transactionally with the effect or use an application outbox.

## Prevent duplicates at the destination

| Destination | How to recognize a retry |
| --- | --- |
| Provider with idempotency support | Forward the same request key on each attempt. |
| API that accepts client-supplied object IDs | Reuse the ID and verify the contents of any existing object. |
| Your database | Add a unique constraint on the key in the table you write to. |

Authenticate, authorize and resolve identifiers on the server on every attempt.
Keep the destination account and payload stable across retries.
The browser supplies the key, so a key alone proves neither identity nor permission.
If you need to reject changed requests across handlers, also persist a canonical fingerprint of the original operation and compare it before writing.
Keep that fingerprint separate from the key so changing a field cannot turn a retry into a new operation.

The JavaScript examples use Web Crypto and Fetch.
Copy this function with the provider example you need.
Use a fixed namespace for each application, environment and operation.

```js
async function destinationKey(namespace, ctx) {
  const identity = JSON.stringify([namespace, ctx.org, ctx.user, ctx.key]);
  const bytes = new TextEncoder().encode(identity);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
```

## Resend

Pass a server-built email and a server-side API token.
The [Resend idempotency window](https://resend.com/docs/dashboard/emails/idempotency-keys) lasts 24 hours.
After that window, reconcile the original delivery before sending again.
If automatic replays can arrive later, enforce the window in your own durable records.

```js
async function sendEmail(email, ctx, token) {
  const key = await destinationKey("app/prod/send_email", ctx);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify(email),
    signal: ctx.signal,
  });
  if (!response.ok) throw new Error("Email delivery unconfirmed");
  const { id } = await response.json();
  if (typeof id !== "string" || !id) throw new Error("Missing email receipt");
  return { id };
}
```

Some client libraries resolve with an error object on failure.
Check that error before returning from `run`, because every resolved JSON value counts as success.

## Google Calendar

The hex digest fits the [event ID format](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert).
Use a fixed, authorized calendar ID and a validated event with no application-private metadata of its own.
The private marker identifies the submitted payload.
On a [409 response](https://developers.google.com/workspace/calendar/api/guides/errors), read the existing event and verify the marker before returning its ID.
Google warns that creation-time collision detection is not guaranteed, so use stronger coordination for higher-risk workflows.

```js
import { canonicalJson } from "@kevinxu-cmd/genui-kit";

async function createEvent(calendarId, event, ctx, token) {
  const id = await destinationKey("app/prod/create_event", ctx);
  const marker = await destinationKey(canonicalJson([calendarId, event]), ctx);
  const url = "https://www.googleapis.com/calendar/v3/calendars/" +
    encodeURIComponent(calendarId) + "/events";
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const extendedProperties = { private: { genuiRequest: marker } };
  let response = await fetch(url, {
    method: "POST", headers, signal: ctx.signal,
    body: JSON.stringify({ ...event, id, extendedProperties }),
  });
  if (response.status === 409) {
    response = await fetch(url + "/" + id, { headers, signal: ctx.signal });
  }
  if (!response.ok) throw new Error("Calendar write unconfirmed");
  const saved = await response.json();
  if (saved.id !== id || saved.status === "cancelled" ||
      saved.extendedProperties?.private?.genuiRequest !== marker) {
    throw new Error("Check the existing event before retrying");
  }
  return { id };
}
```

## PostgreSQL

Here the issue row itself is the effect.
The unique constraint and [ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html) coordinate all writers.
Keep the original title immutable for comparison, even if the displayed title changes.
Retain the key for the whole retry period, including after deletion if you permit it.

```sql
CREATE TABLE issues (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id text NOT NULL,
  user_id text NOT NULL,
  request_key text NOT NULL,
  original_title text NOT NULL,
  title text NOT NULL,
  UNIQUE (org_id, user_id, request_key)
);

CREATE TABLE conversation_actions (
  org_id text NOT NULL,
  user_id text NOT NULL,
  request_key text NOT NULL,
  entry jsonb NOT NULL,
  PRIMARY KEY (org_id, user_id, request_key)
);
```

Use a PostgreSQL client with parameterized queries at the default Read Committed isolation level.
The separate read gets a fresh snapshot if another writer wins.

```js
async function createIssue(db, title, ctx) {
  const identity = [ctx.org, ctx.user, ctx.key];
  const inserted = await db.query(
    "INSERT INTO issues (org_id, user_id, request_key, original_title, title) " +
    "VALUES ($1, $2, $3, $4, $4) ON CONFLICT (org_id, user_id, request_key) " +
    "DO NOTHING RETURNING id::text AS id", [...identity, title]);
  if (inserted.rows.length) return inserted.rows[0];
  const existing = await reconcileIssue(db, title, ctx);
  if (existing.status === "succeeded") return existing.result;
  throw new Error("Issue creation unconfirmed");
}

async function reconcileIssue(db, title, ctx) {
  const existing = await db.query(
    "SELECT id::text AS id, original_title FROM issues " +
    "WHERE org_id = $1 AND user_id = $2 AND request_key = $3",
    [ctx.org, ctx.user, ctx.key]);
  const row = existing.rows[0];
  if (!row) return { status: "unknown" };
  if (row.original_title !== title) throw new Response(null, { status: 409 });
  return { status: "succeeded", result: { id: row.id } };
}

async function recordAction(db, entry, ctx) {
  await db.query(
    "INSERT INTO conversation_actions (org_id, user_id, request_key, entry) " +
    "VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT DO NOTHING",
    [ctx.org, ctx.user, ctx.key, JSON.stringify(entry)]);
}
```

An external send and a database update cannot be made atomic by this constraint.
If a worker dies between them, reconcile with the provider before deciding whether to retry.

## Test a binding

Use `@kevinxu-cmd/genui-kit/server/testing` only with an isolated test destination.
The probe really invokes your binding and an unsafe binding can produce multiple effects.
The probe constructs each handler from your config and bindings so the handlers cannot share an SDK cache.
It submits the same request twice concurrently and replays it through a third fresh handler.
If the action has a reconciliation binding, a fourth handler must recover the same result with a status check.
Use `countRecords` to verify that the conversation has one entry across all handlers.
Count actual rows, accepted deliveries or created objects by key, including duplicates.
A counter on the binding itself measures attempts instead of effects.

This example uses the table and `createIssue` above with a test database and a fixed test identity.

```js
import { assertIdempotentRun } from "@kevinxu-cmd/genui-kit/server/testing";

async function checkIssueBinding(db) {
  const key = crypto.randomUUID();
  const org = "test-org";
  const user = "test-user";
  const origin = "https://test.example";
  const config = {
    question: "What should happen?",
    none: "No action",
    actions: {
      create_issue: {
        label: "Create issue", criterion: "Create an issue", examples: ["file a bug"],
        fields: { title: { label: "Title", kind: "text", required: true } },
      },
    },
  };
  const request = new Request(origin + "/api/genui", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({
      op: "run", action: "create_issue", key, timeZone: "UTC",
      text: "file a bug", fields: { title: "Button does nothing" },
    }),
  });
  await assertIdempotentRun({
    request,
    config,
    makeBindings: () => ({
      identify: () => ({ org, user }),
      origins: [origin],
      run: { create_issue: (fields, ctx) => createIssue(db, fields.title, ctx) },
      reconcile: { create_issue: (fields, ctx) => reconcileIssue(db, fields.title, ctx) },
      record: (entry, ctx) => recordAction(db, entry, ctx),
    }),
    countRecords: async () => {
      const result = await db.query(
        "SELECT count(*)::int AS n FROM conversation_actions WHERE org_id = $1 AND user_id = $2 AND request_key = $3",
        [org, user, key]);
      return result.rows[0].n;
    },
    countEffects: async () => {
      const result = await db.query(
        "SELECT count(*)::int AS n FROM issues WHERE org_id = $1 AND user_id = $2 AND request_key = $3",
        [org, user, key]);
      return result.rows[0].n;
    },
  });
}
```

The counter must start at zero and return one after each phase.
For eventually consistent providers, wait for a reliable count inside the callback.
The probe accepts an explicitly uncertain response during the race and requires a successful replay with a stable result.
It exercises fresh handlers in one process.
A passing probe cannot prove survival across a provider outage, a process crash or an expired key.
