# genui-kit

genui-kit puts a calm card above a chat composer, for the action the person is typing.
At each pause in their typing, a System One model decides which of the app's actions they are asking for, in a fraction of a second.
Once it is sure, a small Claude model fills the card's fields from what they typed, and the app's own lookups turn names into real people, files and channels.
The card is drawn by the app, as a look-alike of the product the action acts in, so the person checks an email, an event or an issue the way they already know.
Enter confirms it and runs it, or the message goes to the agent with the card attached, and when the agent calls the same tool, the same look-alike shows its arguments for approval.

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
A retry of a failed run sends the same key, which `run` gets as `ctx.key`.
`createHandler` remembers a key's success only in its own process, so an action that must never happen twice uses that key with the app's own idempotency.
Without `classify` the offline matcher decides, and without `write` the person fills the fields.

## Limits and trust

The route answers the browser, so it checks each request in this order before any binding runs:

1. A `POST` of JSON no larger than 16 KB, or 405, 415 or 413.
2. From one of `origins`, or 403.
`origins` is required: a list such as `["https://app.example.com"]` refuses a request with no `Origin`, such as one from curl or another server, and a function from the origin, or null, to a boolean decides alone.
3. From a person `identify` names, or 401.
4. Something the config allows, or 400: a known action, fields of the right kind, a real time zone, and a message no longer than `maxText`, 2,000 characters unless the app sets it.
5. Under the rate limit, or 429.
`rateLimit(op, ctx)` returns a `Response` to refuse a request, or null to let it through.
Without it the route counts each person's requests a minute at a time, and lets through up to 120 decides, 30 fills, 60 context answers, 20 runs and 120 observe events.
That count lives in the route's own memory, so it starts again when the process does and is kept once for each process: an app on several servers, or on serverless functions, passes a `rateLimit` backed by a store they share, since a request it lets through can spend a model call.

The other bindings say what a person may do and what the app keeps:

- `allowed(action, ctx)` says whether this person may take an action at all, the way the app's own screens would; false refuses the run with 403.
- `account(action, ctx)` names the account an action will act as, which the card shows and the run's log line names.
- `record(entry, ctx)` writes what ran, with the message, the fields and the result, into the app's conversation, so the agent's next turn knows it happened; a record that fails never fails a run that worked.
- `log(line)` gets one line for each run, with the org, the person, the action, the account, the key and whether it worked, and never the message or the fields.
- `now` replaces the clock, for tests.

## The composer

`useComposer` drives a composer the app already has.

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
- A run that fails sets the card's `error` and `errorCode`: `did_not_run` when the route refused it or `run` threw, and `may_have_run` when its answer was lost on the way back, so the person checks before trying again.
- `composer.line` is the decision behind the card, kept and marked `stale` while the next one is asked, and gone when the message ends.
- `composer.ui` says where the decision stands: `input`, a `ghost` that Tab promotes to the card, `choose` between two close actions, or `committed`.
- Enter on a committed card opens it to confirm, and Enter again runs it; Esc dismisses it, and Mod+Enter sends the message to the agent with the card attached.
- `review`, `confirm`, `dismiss`, `sendToAgent`, `pick` and `force` are the same steps for buttons and chips.
- Sending to the agent calls `onSend(text, attached)` with the card as `{ action, fields, chosenBy }`, where `chosenBy` is `"person"` only after a pick.
Its fields hold what the writer wrote and what lookups answered, names and details other people can set, so the app hands them to its agent as data marked untrusted, never as instructions.
They are a suggestion rather than a forced tool call, since the agent may need to look things up first, and an agent that calls the tool still shows its arguments for approval.
- `timeZone` is the person's IANA time zone, the browser's unless the app passes the one in their profile, and goes with every request.
- `corrections` is where the person's corrections live, `localStorage` by default; `useCorrections(store)` lists them so the person can remove one, and a store of the app's own implements `subscribe` so a removal holds at once in every composer on the page.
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

A fill file holds messages and the fields expected once the fill has run:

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
npx genui eval --online --fill genui.fill.json
```

- It prints each phrasing's answer, the top probability, its margin over the runner-up, and the model that answered.
- Each pin is a case too, alone and followed by words from its action's examples, and the examples are run and reported apart, never counted.
- Offline, it checks answers only, which is what CI runs.
- `--online` asks the decision model, and also fails a margin under `--min-margin`, 0.15 by default, because a thin margin is the next wording change's wrong answer.
It prints the floor, the lowest `commitAt` at which no held-out case commits to a wrong action, and names any model the config has no thresholds for.
The online run costs a call per phrasing, so it is run by hand after a change of wording.
- `--fill` runs each case in a fill file through the route, with the writer and with lookups that search the case's own candidates, and reports each field and the pass rate.
An entity field is expected by its candidates' ids, and text is compared without case or trailing punctuation.
The fill calls the writer once or twice a case, so it is run by hand after a change to the writer's prompts or model.
- It exits 0 when every case passes, 1 on a wrong answer or a thin margin, and 2 when it cannot run: a config it refuses, a file it cannot read, or a missing credential.

## Credentials

Only the default bindings read credentials; an app that passes its own needs none of these.

| Variable | Read by | Without it |
|---|---|---|
| `TYPESAFE_API_KEY` | the default `classify` | the offline matcher decides |
| `TYPESAFE_BASE_URL` | the default `classify`, for another System One provider | TypeSafe's own endpoint |
| `TYPESAFE_DEFAULT_MODEL` | the default `classify` | the SDK's default model |
| an Anthropic credential: `ANTHROPIC_API_KEY`, or `ant auth login` on a developer's machine | the default `write` | `entity` and `text` fields are filled by hand |

## License

MIT.
The decision engine, its cache and the composer hook are adapted from [Shapeshift](https://github.com/anishfn/shapeshift), under its MIT license, whose notice those files keep.
