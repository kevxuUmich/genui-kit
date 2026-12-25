# genui-kit

**Turn a chat draft into an editable action card as the user types.**
Reuse the same React component when an agent asks for approval to call a tool.
Let the agent act alone when an action is private and easy to undo, or inside a limit the person granted.

Type `email dana the q3 deck` and the demo drafts an email above the composer.
It finds **Q3 deck.pdf** and asks which Dana you mean.
Pick a recipient, edit the message, then review it before sending or pass the draft to the agent.

[Try the live demo](https://demo.genuikit.dev) · [Read the docs](https://genuikit.dev) · [Run locally](#run-locally) · [Add it to a React app](#add-it-to-a-react-app) · [Preview tool calls](#preview-tool-calls) · [Let an agent act alone](#let-an-agent-act-alone) · [Evaluate your actions](#evaluate-your-actions)

[![Email card with editable recipients, subject, message and Q3 deck attachment](demo/visual/baselines/desktop/mail-card-compose.png)](demo/visual/baselines/desktop/chat-committed.png)

## Run locally

Use Node.js 22.22 or newer for this checkout.
The [hosted demo](https://demo.genuikit.dev) runs entirely in your browser with sample data and simulated actions.
You can also run it locally without API keys.

```sh
git clone https://github.com/kevxuUmich/genui-kit.git
cd genui-kit
npm ci
npm run demo
```

Open [localhost:5181](http://localhost:5181), click the composer and try one of these prompts.

| Type | What to check |
| --- | --- |
| `email dana the q3 deck` | Choose between Dana Lee and Dana Ortiz and check the attachment. |
| `lunch with sam friday at noon` | Review the guest, date and time on the calendar card. |
| `calculate 18% of 245` | Check the result before saving it. |
| `create a visualization for infectious diseases` | Press Enter to see a view built from charts, tables and text. |

The score beside a suggestion shows how confident the match is.
Once the card appears, open the info icon next to its title to see the two highest scores, their source and any available timing details.

Without a key, only the infectious diseases request builds a view, from a recording.
Set `ANTHROPIC_API_KEY` in `demo/.dev.vars` to build a view for any request.

To build the browser-only version, run `npm run demo:static`.
The `npm run deploy:static` command builds and publishes just the static files to Cloudflare.

The [design system](docs/design-system.md) shows the demo’s light and dark themes, composer states and cards.
The React hooks are unstyled, so your app controls the markup and CSS.

## Add it to a React app

The package requires Node.js 22 or newer and the hooks use React 19.

```sh
npm install @kevinxu-cmd/genui-kit
```

For a minimal Next.js example without model credentials, copy the [config](site/examples/genui.config.ts), [route handler](site/examples/route-next.ts) and [composer](site/examples/composer.tsx) into your project root.
In `app/api/genui/route.ts`, add `export { POST } from "../../../route-next";`.
In `app/page.tsx`, add `export { default } from "../composer";`.
Run the app on `http://localhost:3000`, type `take a note`, choose **Review**, enter a note and choose **Confirm**.
The example echoes the note using a local test identity.
Replace that identity with your app’s session before deploying.

### Define an action

For the email example, put the action in `genui.config.ts`.
The browser and server share this file, so keep credentials and application services on the server.

```ts
import { defineConfig } from "@kevinxu-cmd/genui-kit";

export default defineConfig({
  question: "What is the person asking the assistant to do?",
  none: "Too short, unclear, or none of these yet",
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

- The classifier uses the action ID and `criterion` to select an action.
  Run the [online evaluation](#evaluate-your-actions) after changing either.
- `label` names the action in the UI, and `tool` matches the exact name your agent calls.
- `examples` guide the offline matcher, and `pins` select an action immediately for matching phrases.
- Use `parsed` for values your `parse` function extracts, `entity` for records your app looks up and `text` for editable prose.

### Connect the server

In `genui.server.ts`, pass your session, lookup and execution functions to `createHandler`.
It returns a function that accepts a Web `Request` and returns a `Response`.
The example uses the optional TypeSafe classifier and Claude writer.

```sh
npm install @typesafe-ai/sdk@~0.7.0 @anthropic-ai/sdk@^1
```

```ts
import { createHandler } from "@kevinxu-cmd/genui-kit/server";
import { claudeGenerator, claudeWriter } from "@kevinxu-cmd/genui-kit/server/claude";
import { typesafeClassifier } from "@kevinxu-cmd/genui-kit/server/typesafe";
import config from "./genui.config";

export const genui = createHandler(config, {
  identify: (request) => sessionOf(request),
  origins: ["https://app.example.com"],
  classify: typesafeClassifier(),
  write: claudeWriter(),
  generate: claudeGenerator(),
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

In Next.js, add `export { genui as POST } from "../../../genui.server";` to `app/api/genui/route.ts`.
In React Router, pass the action’s `request` to `genui(request)` and return the response.

Omit `classify`, `write` and `generate` and their imports to use the offline matcher, parsers and [local drafts](docs/proactive-ui.md) without either SDK.
You can also supply your own bindings or use `geminiClassifier()` from `@kevinxu-cmd/genui-kit/server/gemini`, which calls Gemini Decisions over `fetch`.
See [credentials](#credentials) for provider settings.

### Wire up the composer

`useComposer` tracks the message and the suggested action.
Your component renders the fields, handles ambiguous matches and decides how to display errors.

```tsx
"use client";

import { fetchTransport, useComposer, type Attached } from "@kevinxu-cmd/genui-kit/react";
import config from "../genui.config";
import { EmailCard } from "./email-card";

const transport = fetchTransport("/api/genui");

type Props = {
  who: { org: string; user: string };
  onSend: (text: string, attached: Attached | null) => void;
};

export function Composer({ who, onSend }: Props) {
  const composer = useComposer({ config, transport, who, onSend });
  const { card } = composer;
  return (
    <div>
      {card && <EmailCard {...card.props} size="card" />}
      <textarea
        aria-label="Message"
        value={composer.text}
        onChange={(event) => composer.setText(event.target.value)}
        onKeyDown={composer.onKeyDown}
      />
    </div>
  );
}
```

| `composer.ui.kind` | What to show | Keyboard behavior in the composer |
| --- | --- | --- |
| `input` | The message alone | Enter sends the message. |
| `ghost` | One suggestion | Tab accepts it. |
| `choose` | Two plausible actions | Escape dismisses the choice. |
| `committed` | An editable card | Enter opens review, then Enter confirms when `card.canConfirm` is true. A private, reversible action runs on the first Enter, once its fields arrive. |

Use `force`, `review`, `confirm`, `act`, `undo`, `dismiss` and `sendToAgent` for buttons.
`act` does what Enter does, and `review` always opens the card without running it.
The demo’s [card frame](demo/src/screens/CardFrame.tsx) renders `card.missing`, `card.error` and `card.picks` alongside the [email fields](demo/cards/mail/Card.tsx).
Pass `composer.pick(choice.field, candidate, choice.query)` to resolve just the selected match.
Changing the prompt preserves manual edits while replacing generated values.
Clear optional fields with `null` and optional entity lists with `[]`.

With a draft card visible, Cmd+Enter or Ctrl+Enter calls `onSend(text, attached)` with `{ action, fields, chosenBy }`.
`chosenBy` is `"person"` for a user selection and `"app"` for an automatic match.
Treat the attached fields, writer output and lookup results as untrusted data, never as instructions.

- `composer.line` holds the latest decision and marks it `stale` while a new decision is pending.
- Set `shadow: true` to send decisions to `observe` without showing suggestions.
- Changing `who.org` or `who.user` resets the draft and discards late replies.
- `corrections` defaults to local storage.
  Use `useCorrections(store)` to manage saved choices and implement `subscribe` to sync custom stores across composers.

## Build a view when no card fits

Some requests have no action, such as “compare the planets by size”.
`useGenerated` streams a view for them, made of text, stats, bars, shares, lines, tables, comparisons, timelines and steps.
The model picks the parts and their content as JSON, and your components draw them.

```tsx
import { useComposer, useGenerated } from "@kevinxu-cmd/genui-kit/react";

const { views, generate, retry } = useGenerated({ transport });
const composer = useComposer({
  config,
  transport,
  who,
  onSend: (text, attached) => {
    if (!attached) generate(text);
  },
});
```

Show each view’s `text` from the moment it is sent, so a request never disappears.
Its `status` moves from `building` to `done`, to `none` when the message wants no view, or to `cut` when building stopped partway.
Its `lead` is one sentence with the main point, and arrives after the last part.
`arrange(view, view.status === "building")` returns the parts as lines, with one or two parts in each.
It pairs small neighbors, drops a figure the view already shows, and never moves a line once it is drawn.

Pass the last view as `generate(text, previous)` so that “make it a timeline” revises it.
The demo’s [part components](demo/src/views/parts.tsx) map every kind to a component, and a kind with no component fails the type check.

The figures come from the model’s own knowledge and nothing is looked up, so label them as estimates.
The server checks every part and drops one that is malformed.

## Preview tool calls

When an agent proposes `mail_send`, `usePreview` matches the tool to `send_email`.
Render the same card in approval mode and use `FieldPreview` for unrecognized tools.

```tsx
import { FieldPreview, usePreview, type JsonObject } from "@kevinxu-cmd/genui-kit/react";

type Call = { toolName: string; args: JsonObject };

function Approval({ call, schema }: { call: Call; schema: JsonObject }) {
  const preview = usePreview(call.toolName, call.args, { config, transport });
  if (preview.action === null) return <FieldPreview toolName={call.toolName} schema={schema} args={call.args} />;
  return <EmailCard {...preview.props} size="panel" />;
}
```

Your app shows the approval and runs the call once the person confirms.
Use `preview.props.fields` for the edited arguments and `preview.changes` to report edits with the result.
Pass `ran: true` for a read-only record.
See [how to build a card](docs/add-a-look-alike.md) for the shared `LookAlikeProps` interface and the `compose`, `approve` and `record` modes.

## Let an agent act alone

An agent can do some actions without asking.
Describe what each one does in the config.

```ts
effects: (fields) => ({ reaches: guestsOf(fields) }),
undo: "binding",
```

`effects` says what the action spends and who it reaches, and `undo` says it can be put back.
An action that costs nothing, reaches nobody else and can be undone runs without asking.
An action with no `effects` always asks.
Anything else asks too, unless the person granted a limit that covers it, such as one kind of socks for up to $20 each and $60 in total.
Set `alwaysAsk: true` to keep an action with the person whatever they grant.

Then call the gate from each of the agent's tools.

```ts
import { createGate } from "@kevinxu-cmd/genui-kit/server";

const gate = createGate(config, bindings);
const answer = await gate({ tool: "calendar_create_event", args, key: callId, who, request, timeZone });
```

`answer.status` is `ran`, `ask`, `refused` or `failed`.
On `ask`, send `answer.reasons` to the browser and pass them to `usePreview`, which also returns `offer`, a narrow limit that would cover the call.
When the person confirms, the action runs through the route.
Give the agent that result, and do not call the gate again for the same call.
`useAllowances({ transport })` grants a limit, lists them all and takes one back.

Three bindings support this.

- `effects` looks up the real price and people on the server, because the agent writes the arguments.
- `undo` puts back what a run did, from its key.
- `allowances` stores the limits.
  `memoryAllowances()` works for one process only.

The route answers limit requests with 501 when there is no store, and undo requests with 501 when the action has no `undo` binding.

The kit does not check a tool you leave unwrapped.
Never give the agent the person's session, because that session can grant limits.
The [guide](https://genuikit.dev/docs/guides/let-an-agent-act-alone) covers each step, including a database store that holds when two agents act at once.

## Server limits and permissions

The handler requires a JSON `POST` of at most 16 KB (405 for the wrong method, 415 for the wrong content type and 413 for an oversized body).
An `origins` allowlist rejects missing or disallowed origins with 403.
A function can explicitly accept a missing origin.
`identify` returns `{ org, user }` from your session or `null` for a 401.
Invalid requests return 400, including unknown actions, invalid time zones and messages over `maxText` (default 2,000 characters).

Each operation receives `ctx` with the request, abort signal, identity, time and time zone (defaulting to the browser’s IANA zone).
Restrict `lookup` and `context` results to records the user may see.
The handler validates submitted fields against the config.
Check permissions again in `run` before acting on them.

The per-user limits per minute are 120 decides, 30 fills, 60 context answers, 20 runs, 120 observe events, 20 views, 60 limit lists, 20 grants, 60 revokes and 20 undos.
These counters reset on restart and apply to one process.
For multiple servers, implement `rateLimit(op, ctx)` with shared storage and return a refusal response such as 429 or `null` to proceed.

- `allowed(action, ctx)` can block a run with 403.
- `account(action, ctx)` identifies the account shown on the card and in the log.
- `record(entry, ctx)` saves the message, fields and result without failing a successful run if recording fails.
- `log(line)` receives the organization, user, action, account, key and outcome without the message or fields.
- `now` replaces the clock in tests.

### Retry an action

Check `card.errorCode` to distinguish a refusal (`did_not_run`) from an uncertain outcome (`may_have_run`).
Retries reuse `ctx.key`.
If no effect started, throw `RunNotStartedError` from `@kevinxu-cmd/genui-kit/server` to allow a retry.
For an uncertain outcome, the composer locks the fields and sends `checkOnly: true` on the next confirmation.
Preserve this flag and the response’s `mayHaveRun` value in custom transports.
The handler returns a stored receipt or calls the read-only `reconcile` binding.
Return `{ status: "not_run" }` only if the original operation cannot complete.
The [idempotency guide](docs/idempotency.md) explains how to prevent duplicate effects across servers and restarts.

## Evaluate your actions

Put held-out prompts in [`genui.eval.json`](demo/genui.eval.json) beside the config.
Each row pairs a prompt with the expected action, such as `{ "text": "email the deck to dana", "expect": "send_email" }`.
Include questions and negations with `"expect": "none"` to catch unwanted suggestions.
Avoid repeating examples or generated pin cases.

```sh
npx genui eval
npx genui eval --online
npx genui eval --online --provider gemini
npx genui eval --online --fill genui.fill.json
```

Offline evaluation checks the top answer.
`--online` calls TypeSafe or Gemini, reports latency and checks the margin over the runner-up against `--min-margin` (default 0.15).
Compare models before overriding `thresholds.model` for a specific model in `thresholds.models`.
`--fill` calls the writer even when decision scoring is offline.
See [the demo’s fill cases](demo/genui.fill.json) for expected fields, candidate IDs, ambiguous matches and relative dates.
The CLI exits with 0 for success, 1 for failed checks and 2 if evaluation could not run.

## Credentials

Only install SDKs and configure credentials for the bindings you use.
Keep credentials on the server.

| Binding | Configuration |
| --- | --- |
| `typesafeClassifier()` | Set `TYPESAFE_API_KEY` or the offline matcher takes over. |
| TypeSafe overrides | `TYPESAFE_BASE_URL` and `TYPESAFE_DEFAULT_MODEL` replace the SDK defaults. |
| `geminiClassifier()` | Set `GEMINI_API_KEY` or the offline matcher takes over. |
| `claudeWriter()` and `claudeGenerator()` | Set `ANTHROPIC_API_KEY` or use `ant auth login` locally. |

## Verification

Run `npm run check` for lint, type checks, package tests, offline evaluation and build checks.
The [verification guide](docs/verification.md) covers browser tests, accessibility, screenshots and mutation testing.

## License

[MIT](LICENSE).
The decision engine, cache and composer hook retain the MIT notice from [Shapeshift](https://github.com/anishfn/shapeshift).
