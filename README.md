# genui-kit

genui-kit puts a calm card above a chat composer, for the action the person is typing.
At each pause in their typing, a System One model decides which of the app's actions they are asking for, in a fraction of a second.
Once it is sure, a small Claude model fills the card's fields from what they typed, and the app's own lookups turn names into real people, files and channels.
The card is drawn by the app, as a look-alike of the product the action acts in, so the person checks an email, an event or an issue the way they already know.
Enter confirms it and runs it, or the message goes to the agent with the card attached, and when the agent calls the same tool, the same look-alike shows its arguments for approval.

## Design system

The [design system](docs/design-system.md) shows the demo’s visual tokens, composer states and editable action cards.
The React package stays unstyled.

## Install

```sh
npm install genui-kit
npm install @typesafe-ai/sdk@~0.7.0 @anthropic-ai/sdk
```

The second line is for the default bindings, which are the only code that imports a model SDK.
An app with a model gateway of its own passes its own `classify` and `write` and installs neither.
genui-kit needs Node 22 or newer.

## The config

One file names the actions, the wording the model decides on, and the fields each card holds.
The server and the browser both import it, so it holds only data and pure functions.

```ts
// genui.config.ts
import { defineConfig } from "genui-kit";

export default defineConfig({
  question: "What is the person asking the assistant to do?",
  none: "Too short, unclear, or none of these yet",
  thresholds: {
    model: { commitAt: 0.7 },
    models: { "<model id>": { commitAt: 0.74 } },
  },
  actions: {
    send_email: {
      label: "Send an email",
      criterion: "Sending an email message to one or more people",
      examples: ["email dana the q3 deck", "email sam the notes from friday"],
      pins: ["send an email"],
      tool: "mail_send",
      fields: {
        to: { label: "To", kind: "entity", lookup: "contact", many: true, required: true },
        attachment: { label: "Attachment", kind: "entity", lookup: "file" },
        subject: { label: "Subject", kind: "text", required: true },
        body: { label: "Body", kind: "text", required: true },
      },
    },
  },
});
```

- The model sees each action's id and its `criterion`, so both are wording: change them, and run the online eval.
- `label` is what the person sees, and never reaches a model.
- `examples` feed the offline matcher, which decides when no model is set up, and `pins` are phrasings that commit their action at once.
- A field's `kind` says who fills it: `parsed` by the action's `parse` function, `entity` by a lookup and the person, `text` by the writer.
- `tool` is the exact name the app's agent calls the tool by, which is how an agent's call finds its look-alike.

## The route

The app mounts one route.
`createHandler` takes the config and the app's bindings, and returns a function from a Web `Request` to a `Response`.

```ts
// genui.server.ts
import { createHandler } from "genui-kit/server";
import { claudeWriter } from "genui-kit/server/claude";
import { typesafeClassifier } from "genui-kit/server/typesafe";
import config from "./genui.config";

export const genui = createHandler(config, {
  identify: (request) => sessionOf(request),
  origins: ["https://app.example.com"],
  classify: typesafeClassifier(),
  write: claudeWriter(),
  lookup: {
    contact: (query, ctx) => searchContacts(ctx, query),
    file: (query, ctx) => searchFiles(ctx, query),
  },
  run: {
    send_email: (fields, ctx) => sendEmail(ctx, fields),
  },
  record: (entry, ctx) => appendToConversation(ctx, entry),
});
```

In Next, the route file exports it as it is:

```ts
// app/api/genui/route.ts
export { genui as POST } from "../../../genui.server";
```

In React Router, an action hands it the request:

```ts
// app/routes/api.genui.ts
import type { ActionFunctionArgs } from "react-router";
import { genui } from "../genui.server";

export const action = ({ request }: ActionFunctionArgs) => genui(request);
```

Every binding gets `ctx`, with the request, its abort signal, the org and the person from `identify`, the person's time zone, which the composer sends with every request, and the time.
`identify` returns `{ org, user }` from the app's own session, or null, which answers 401 before anything else runs.
Each `lookup` answers only what this person may see, the way the app's own screens would.
`context` gets its query from the browser too, so it answers the same way: only what this person may see.
`run` is called when the browser confirms a card, with fields checked on the server against the config.
The route is an endpoint like any other, so `run` checks that this person may take the action, the way the app's own endpoint for it would; a confirm proves only that a request arrived.
An optional field can be cleared with `null`, and an optional list of entities can be cleared with `[]`.
Changing the prompt clears generated values and keeps hand edits while a new fill runs.

Without `classify` the offline matcher decides.
Without `write`, parsers and optional drafts can still propose editable values.
The [proactive UI guide](docs/proactive-ui.md) explains how to show a useful draft while someone types and let the writer refine it.

`geminiClassifier()` from `genui-kit/server/gemini` can take the place of `typesafeClassifier()`.
It asks Google's Gemini Decisions API over `fetch`, so it needs no SDK, and it asks `gemini-decision-2` unless `model` names another.
A model's numbers are its own, so it decides on `thresholds.model` until its online eval earns it an entry in `thresholds.models`.

## Limits and trust

1. The route requires a JSON `POST` no larger than 16 KB and rejects violations with 405, 415 or 413.
2. The required `origins` check rejects disallowed origins with 403.
An allowlist such as `["https://app.example.com"]` rejects a missing Origin header, while a function can explicitly allow a null origin.
3. `identify` must return the signed-in person or the route responds with 401.
4. Invalid requests get 400, including unknown actions, invalid time zones and messages over `maxText` (2,000 characters by default).
5. The default per-person limits per minute are 120 decides, 30 fills, 60 context answers, 20 runs and 120 observe events.
The counters reset on restart and apply to one process, so use a shared store across servers or serverless functions to limit model calls.
`rateLimit(op, ctx)` replaces those counters and returns a refusal response such as 429 or null to proceed.

- `allowed(action, ctx)` returns false to refuse a run with 403.
- `account(action, ctx)` identifies the account shown on the card and in the run log.
- `record(entry, ctx)` saves the message, fields and result in the conversation without turning a successful action into a failure if recording fails.
- `log(line)` receives the organization, user, action, account, key and outcome without the message or fields.
- `now` replaces the clock in tests.

### Retrying an action

A retry sends the original key as `ctx.key`.
If no effect started, the binding can throw `RunNotStartedError` from `genui-kit/server` to permit another attempt.
An unexpected exception, HTTP 408 or a server error can leave the outcome uncertain.
The composer locks the submitted fields and sends `checkOnly: true` on the next confirmation.
Custom transports must preserve this flag and the response's `mayHaveRun` value.
The handler returns a known receipt or calls the optional read-only `reconcile` binding for the action.
Only return `{ status: "not_run" }` if the original operation cannot complete, which unlocks a separate confirmation.
If the outcome remains unknown, check the destination before starting a new submission.

Each handler joins pending requests and remembers the last 1,000 successful or uncertain outcomes.
Reusing a remembered key for the same org and user with different text, fields or action returns HTTP 409 (`key_conflict`).
Use durable idempotency at the destination to protect against restarts, eviction and multiple processes.
The [idempotency guide](docs/idempotency.md) covers reconciliation, Resend, Google Calendar, PostgreSQL and testing a binding with `assertIdempotentRun` from `genui-kit/server/testing`.

## The composer

`useComposer` starts a fresh draft when `who.org` or `who.user` changes and ignores late replies from the previous session.

```tsx
import { fetchTransport, useComposer } from "genui-kit/react";
import config from "../genui.config";
import { EmailCard } from "./email-card";

const transport = fetchTransport("/api/genui");

export function Composer({ who, send }: { who: { org: string; user: string }; send: (text: string) => void }) {
  const composer = useComposer({ config, transport, who, onSend: send });
  return (
    <div>
      {composer.card && <EmailCard {...composer.card.props} size="card" />}
      <textarea value={composer.text} onChange={(event) => composer.setText(event.target.value)} onKeyDown={composer.onKeyDown} />
    </div>
  );
}
```

- `composer.card` is the card to draw, or null, with its look-alike props, the required fields still missing, each name still waiting on a pick with its candidates, and whether Confirm is ready.
- A failed run sets `error` and `errorCode` to distinguish a definite refusal (`did_not_run`) from an uncertain outcome (`may_have_run`).
- `composer.line` is the decision behind the card, kept and marked `stale` while the next one is asked, and gone when the message ends.
- `composer.ui` says where the decision stands: `input`, a `ghost` that Tab promotes to the card, `choose` between two close actions, or `committed`.
- Enter on a committed card opens it to confirm, and Enter again runs it; Esc dismisses it, and Mod+Enter sends the message to the agent with the card attached.
- `review`, `confirm`, `dismiss`, `sendToAgent`, `pick` and `force` are the same steps for buttons and chips.
- Pass `composer.pick(choice.field, candidate, choice.query)` so a person listed under two names answers only the question they selected.
- Sending to the agent calls `onSend(text, attached)` with `{ action, fields, chosenBy }` and marks `chosenBy` as `"person"` when the person chose the action.
Treat writer output and lookup results as untrusted data, never as instructions.
The agent can look up more information and should show any proposed tool arguments for approval.
- `timeZone` defaults to the browser's IANA time zone and goes with every request.
- `corrections` defaults to local storage, and `useCorrections(store)` lets a person review and remove saved choices.
Implement `subscribe` on custom stores to propagate changes to every composer on the page.
- `shadow: true` runs the decision unseen and reports it through the route's `observe` binding, so the model's thresholds can be set from the app's own traffic before any card is shown.

## Previews and look-alikes

A look-alike is the app's own component for an action, drawn wherever the action shows, with the same props:

```ts
interface LookAlikeProps<F extends JsonObject, C extends JsonValue> {
  fields: F;
  context: C | undefined;
  set: (patch: Partial<F>) => void;
  size: "card" | "panel";
  mode: "compose" | "approve" | "record";
}
```

When the agent calls a tool, `usePreview` gives the same props for the call's arguments, plus the person's `changes`, which the app returns with the tool's result.
A tool with no look-alike draws as `FieldPreview`, one row per argument as plain text, unstyled, with its class names from the app.

```tsx
import { FieldPreview, usePreview, type JsonObject } from "genui-kit/react";

function Approval({ call, schema }: { call: { toolName: string; args: JsonObject }; schema: JsonObject }) {
  const preview = usePreview(call.toolName, call.args, { config, transport });
  if (preview.action === null) return <FieldPreview toolName={call.toolName} schema={schema} args={call.args} />;
  return <EmailCard {...preview.props} size="panel" />;
}
```

## genui eval

`genui.eval.json`, beside the config, holds phrasings that are in no action's examples, with the answer each should land on:

```json
[
  { "text": "email the deck to dana", "expect": "send_email" },
  { "text": "what time is it", "expect": "none" }
]
```

Use a different phrasing for each case.
The CLI rejects empty suites, repeated phrasings, examples and generated pin cases.

A fill file holds messages and the fields expected after the fill.

```json
[
  {
    "text": "email dana the q3 deck",
    "action": "send_email",
    "expect": { "to": ["c-dana"], "subject": "Q3 deck" },
    "candidates": {
      "contact": [{ "id": "c-dana", "label": "Dana Ruiz", "detail": "dana@company.example", "value": "dana@company.example" }]
    }
  }
]
```

```sh
npx genui eval
npx genui eval --online
npx genui eval --online --provider gemini
npx genui eval --online --fill genui.fill.json
```

Each decision row shows the answer, top probability, margin over the runner-up and model.
The summary counts held-out answers by action and shows how the configured thresholds would present each answer in a fresh composer.
A committed card for the wrong action counts as a wrong commit.
Any suggestion on a `none` case is unwanted.
An action is missed when it appears neither on its own nor in a choice.
Pins run separately, alone and followed by words from their examples.
They count toward passing, while examples only appear in the report.

Offline evaluation checks the top answer.
The English word matcher distinguishes leading negations and common information requests from commands.
Include examples of those forms if your app supports them.
A negative inside the message body still lets the command match.

`--online` asks the decision model once per phrasing and also checks the margin against `--min-margin` (default 0.15).
It asks TypeSafe, and `--provider gemini` asks Gemini Decisions instead, so two models can be compared on the same cases.
The report gives a conservative floor for a shared `commitAt` and the model's latency over phrasings asked one at a time, and it names uncalibrated models.
A wrong answer with probability 1 needs a change to the model or wording before a threshold can prevent it.

`--fill` uses the writer even when decision scoring is offline.
It runs the fill route against the case's own candidates and compares only fields in `expect`.
Use candidate ids for entity values, arrays of ids for many-valued fields, and `null` for an absent value.
Text comparisons ignore case and trailing punctuation.
For an ambiguous recipient, use `"expect": { "to": [] }` with `"picks": { "to": ["dana-lee", "dana-ortiz"] }` to require both choices in either order.
An unresolved choice on a checked field fails unless it is expected.
For relative dates, set `"now": "2026-12-15T02:30:00Z"` and `"timeZone": "America/Los_Angeles"` on the case.
The defaults are the current time and UTC.

Exit code 0 means every scored check passed.
Code 1 means an answer, margin, field or choice failed.
Code 2 means the evaluation could not run, for example because of an invalid file or a missing credential.

## Checking a checkout

`npm run check` runs lint, typechecking, packaged consumer checks, tests, offline evaluation and production size and timing checks.
See the [verification guide](docs/verification.md) for details, browser tests, accessibility scans, screenshot comparisons and mutation testing.

## Credentials

Only the bindings genui-kit ships read credentials; an app that passes its own needs none of these.

| Variable | Read by | Without it |
|---|---|---|
| `TYPESAFE_API_KEY` | the default `classify` | the offline matcher decides |
| `TYPESAFE_BASE_URL` | the default `classify`, for another System One provider | TypeSafe's own endpoint |
| `TYPESAFE_DEFAULT_MODEL` | the default `classify` | the SDK's default model |
| `GEMINI_API_KEY` | `geminiClassifier()` | the offline matcher decides |
| an Anthropic credential: `ANTHROPIC_API_KEY`, or `ant auth login` on a developer's machine | the default `write` | `entity` and `text` fields are filled by hand |

## License

MIT.
The decision engine, its cache and the composer hook are adapted from [Shapeshift](https://github.com/anishfn/shapeshift), under its MIT license, whose notice those files keep.
