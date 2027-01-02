# genui-kit design

Approved on 2026-12-15 for `@kevinxu-cmd/genui-kit`.
This document records the original design and measurements.
For current setup instructions, see the [README](https://github.com/kevxuUmich/genui-kit#readme).

## Intent

[Ian Lapham's observation about agent interfaces](https://x.com/ianlapham/status/2126190821351280875) prompted a practical question for the composer.
How can someone see and change what an agent is about to do?

A chat message like “email Nora the Q3 deck” leaves two details worth checking before sending.
Which Nora did the app find, and which file did it attach?
An email draft lets the user check and correct both in place.

The same card serves two purposes.

1. In the composer, it previews an action while the user types.
   Enter opens the draft for review, even if some fields are still loading.
   The user can confirm the action directly or send the request and suggested fields to the agent.
2. When an agent proposes a tool call that needs approval, the card displays its arguments.
   The user can edit those arguments before the tool runs.
   Private, reversible actions that cost nothing and calls covered by a user-granted limit can run directly and leave a receipt.

A calendar card shows both attendees' busy times so the user can drag an event to a free slot.
An issue card shows the surrounding board so the user can move an issue to another column.
On wider screens, a panel beside the thread shows the full week or board and shares edits with the compact card.
The demo includes both Agent Home and Chat Assistant in one workspace.

### How the app selects a card

The design builds on [Shapeshift](https://github.com/anishfn/shapeshift) (MIT).
A fast classifier picks a configured action, application code computes field values and a state machine keeps the card stable across keystrokes.
genui-kit moves the action definitions into a shared config and adds text drafting, tool execution and editable approvals.
The decision model can be TypeSafe's Jev or another endpoint that implements the System One protocol.

For requests without an action, a language model can arrange a view from a fixed set of parts.
The app renders the parts with its own components.

| Participant | Responsibility | Timing |
|---|---|---|
| Decision model | Score the available actions when typing pauses | 0.13 to 0.38 seconds of model time per call in the computer-use repo |
| Application code | Parse dates and amounts, rank search results, fetch context and execute confirmed actions | Milliseconds to one round trip |
| Writer (Claude Haiku 5.5 by default) | Extract search terms such as “Nora” and “Q3 deck” and draft the subject and body | Runs as the card opens, latency unmeasured |
| View model (Claude Haiku 5.5 by default) | Arrange a response from supported parts | First row in 2.0 seconds at the median, 2.8 seconds maximum across 24 requests |
| User | Resolve ambiguous matches, edit fields and confirm | Depends on the draft |
| App's agent | Handle requests sent to the conversation with a suggested action | Normal agent response time |

### Why wording belongs in the config

System One models can give an option's name more weight than its definition (arXiv 2609.26758).
In the computer-use project, overlapping options repeatedly caused the model to hesitate.
Keep names, criteria, examples, thresholds and pins together so app developers can tune them.
A separate evaluation file checks whether wording changes alter the result for held-out phrases.

## Goals

- One package, one config file per app, consumed by a TypeScript server and a React client.
- Works with no API key (an offline matcher built from the config, and fields the person fills by hand), with a decision model when its key is set, with the writer when its credential is set, and through an app's own model gateway when it has one.
- Pinned core actions in two layers: the app's pins in the config, and each person's own corrections on top.
- A card that opens the instant Enter is pressed, fills while it is open, and runs on one confirm.
- Previews for tool calls in two tiers: a generic field preview for every tool, and look-alikes for the two or three core actions an app chooses, which look like the product, show what is around the action, and are edited by hand.
- An eval command that runs phrasings the config has never seen, and reports what each lands on, with its probability and margin.
- A demo page with ten actions to try in Agent Home and Chat Assistant, available through a hosted route or offline without keys.
- A measured report: time from clone to the demo running, time from install to the first card in a real app, time to add one look-alike by following the guide, the composer's timings, the hosted route's cost, and what an app changes to adopt it.

## Non-goals

- An LLM writing markup or code.
Models pick among actions the app declared, write field values, and arrange a view from a fixed set of parts.
The app's own components draw all of it.
- A new wire format.
If one is needed later, it is A2UI (see the seams).
- Styled components.
Apps have design systems of their own, often held by lint, so the package ships behaviour and unstyled parts, and each app styles them.
- Editors in the package.
The demo's look-alikes are code to copy, and the package holds only what a look-alike plugs into (see Approaches considered).
- A decision service.
The decision runs in the app's own server code.
- Shapeshift's extra signal questions (tone, urgency, and so on) and its 19 consumer cards.
- Learning across people.
A person's corrections apply to that person only.
- In v1: a model choosing among candidates, and a model checking the finished card (see v1).
- Running the agent's tools for the app.
The app calls the gate from its own tool code, so a tool the app does not wrap is not checked.

## Failure cases

- The card or panel flickers between actions as the user types.
- A pinned phrase overrides the user's explicit choice.
- A significant write the person neither saw first nor allowed with a limit, whichever path makes it: the card or the agent (see When an action needs the person).
- A model deciding that an action is not significant, or widening what may run alone.
- A limit created or raised by anything other than the person's own signed-in request.
- An "always allow" with no ceiling.
Every limit has a count and a window, and a money limit has a cap for each action and a total.
- A check that lives only in the browser.
- A receipt that hides that nobody approved it.
- A late fill overwrites a manual edit, or the tool receives an older value.
- A cache, store or context lookup exposes another user's data.
  Scope all three to the organization and user.
- Private code, names or data from adoption tests appear in the public repository.
  Publish only findings that apply across apps.

## Approaches considered

### Package structure

A shared logic package keeps fixes to the state machine and pin matching in one place.
Each app can use its own design system.
Copying a template into every app would require backporting fixes to each copy.
A standalone decision service would support more languages but add a deployment and a network round trip to a 200 ms interaction budget.

### What Enter does

The original design ran a complete card on Enter and handed incomplete drafts to the agent.
In practice, the writer needs the last word of the prompt to finish the subject and body.
Someone who presses Enter immediately after typing would usually end up waiting for the agent.

Opening the card on Enter lets the user review fields as they arrive.
A separate confirmation runs the action directly, and a keyboard shortcut sends the draft to the agent when needed.
Always routing through the agent would slow down simple requests.
Discarding the suggestion on Enter would waste the work of matching the action.

### Where editors live

Apps with a calendar or board can register their existing editor.
Others can copy a self-contained demo folder and restyle it.
The package supplies the interfaces for context, edits and shared card and panel state.

Shipping unstyled editors such as `useTimeSlot` and `useBoardMove` would put snapping, keyboard navigation, time zones and accessibility in the package.
A separate collection of styled cards would add another release to maintain.
Revisit that option if developers struggle to extract a card by following the guide.

## v1

- The classifier or offline matcher scores actions.
  Thresholds account for the top score and its margin over the next choice.
- The app parses structured values and ranks lookup results.
  The writer extracts search terms and drafts text in parallel.
  Users resolve ambiguous matches and review the completed card.
- Each action can request context when its query changes.
- Enter opens a committed card.
  Confirmation requires all mandatory fields, and manual edits survive later fills.
  Eligible private, reversible actions can run on Enter once the fields arrive.
- Users can grant and revoke limits on what agents can do without further approval.
- The agent receives the action as a suggestion.
  Users can edit proposed tool calls, and the result reports those changes to the agent.
- The browser stores corrections.
- `FieldPreview` handles unfamiliar tools alongside editable previews for ten demo actions.
- Online evaluation and a shadow run establish thresholds for each model before users see suggestions.

Future options depend on the measurements in the report.
They include model-assisted candidate selection and review, cross-device corrections and personal pins.
Other proposals include comparing multiple sources on a card and invalidating an approval when a source changes.

## Design

### The package

One npm package with subpath exports, so an app installs one thing:

| Import | Holds | Runs in |
|---|---|---|
| `@kevinxu-cmd/genui-kit` | `defineConfig`, types, the offline matcher, pin matching, the state machine, `fieldsFromSchema`, and `judge`, the rule for what may run alone | anywhere |
| `@kevinxu-cmd/genui-kit/server` | `createHandler(config, bindings)`: one Web `Request` in, a `Response` out, for every step; `createGate(config, bindings)`, which the app's agent tools call; `memoryAllowances()`; config validation | the app's server |
| `@kevinxu-cmd/genui-kit/server/typesafe` | `typesafeClassifier()`, the default `classify` binding, and `typesafePicker()`, a `pick` binding | the app's server |
| `@kevinxu-cmd/genui-kit/server/gemini` | `geminiClassifier()`, a `classify` binding over Google's Gemini Decisions API, and `geminiPicker()`, a `pick` binding over the same API, with no SDK | the app's server |
| `@kevinxu-cmd/genui-kit/server/claude` | `claudeWriter()`, the default `write` binding, `claudeGenerator()`, the default `generate` binding, `claudeStyler()`, the default `style` binding, and `claudeDrawer()`, the default `draw` binding | the app's server |
| `@kevinxu-cmd/genui-kit/react` | `useComposer`, `useGenerated`, `usePreview(toolName, args)`, `useAllowances`, `useCorrections`, `FieldPreview` (unstyled), `useDrawnCard` with `DrawnCard`, and the `LookAlikeProps` type | the browser |
| `@kevinxu-cmd/genui-kit/kit.css` | the look of the parts in a `DrawnCard`, for an app that does not write its own | the browser |
| `genui` (bin) | `genui eval` | the developer's terminal and CI |

The two defaults are the only files that import a model SDK, so an app with a model gateway of its own passes its own bindings and never installs either SDK.
Both SDKs are optional peer dependencies.
genui-kit requires Node 22 or newer: Node 20 reached its end of life in April 2026, and TypeSafe's SDK declares 22.

The app mounts one route, and the request's body names the step:

- `{ "op": "decide", "text" }` at each pause in typing, answered with one JSON result.
- `{ "op": "fill", "text", "action" }` once a card commits, and again on Enter.
It is answered as newline-delimited JSON: one line per step with the fields it set, then a last line with `complete` and, if false, the reason.
- `{ "op": "context", "action", "query" }` when an action's context query changes, answered with one JSON result.
- `{ "op": "run", "action", "fields", "key" }` on confirm, where `key` is the card's idempotency key, answered with the action's result.
- `{ "op": "generate", "text", "previous" }` when a message is sent with no card, answered as newline-delimited JSON: the title, each part as it closes, then a last line with `done`, `none` or `cut`.
- `{ "op": "design", "tool" }` when a tool has no card, answered with one JSON result: a part for each field, the look, and whether both models answered.
- `{ "op": "draw", "tool", "piece", "look" }` when a list on such a card needs its own drawing, answered with one piece as HTML.
- `{ "op": "allowances" }`, `{ "op": "grant", "allowance" }` and `{ "op": "revoke", "id" }` list, grant and take back the person's limits.
- `{ "op": "undo", "action", "key" }` undoes a run, through the action's `undo` binding.

A `run` that carries `"auto": true` means no person confirmed it.
The server judges it with no limits, and answers with the reasons when it should ask.

Every request also carries `"timeZone"`, the person's IANA time zone, which the composer sends and the route checks, so every binding reads dates as the person means them.

`createHandler` returns a function from a Web `Request` to a `Response`.
Next route handlers and Workers take it as it is, React Router actions and Hono take it in one line, and an Express or Vite middleware adapts it in a few.
Every key and credential is read only on the server.

The config file is imported by both sides: the server for the decision, the browser for labels, field names, pins, context queries and the list of actions.
So it holds only data and pure functions: no secrets, no model calls, no data access.
Anything that needs a credential, the app's database or the app's session is a **binding**, passed to `createHandler` on the server only:

```ts
// the app's route, e.g. app/api/genui/route.ts
import { createHandler } from "@kevinxu-cmd/genui-kit/server";
import { typesafeClassifier } from "@kevinxu-cmd/genui-kit/server/typesafe";
import { claudeWriter } from "@kevinxu-cmd/genui-kit/server/claude";
import config from "../genui.config";

export const POST = createHandler(config, {
  identify: (request) => getSession(request),            // { org, user } from the app's own session, or null
  classify: typesafeClassifier(),                        // or a call through the app's own model gateway
  write: claudeWriter({ model: "claude-haiku-5-5" }),    // likewise
  lookup: {
    contact: (query, ctx) => searchContacts(ctx, query), // [{ id, label, detail, value }]
    file: (query, ctx) => searchFiles(ctx, query),
  },
  context: {
    create_event: (query, ctx) => busyTimes(ctx, query), // what is around the action, as plain data
  },
  run: {
    send_email: (fields, ctx) => sendEmail(ctx, fields),
    create_event: (fields, ctx) => createEvent(ctx, fields),
  },
  record: (entry, ctx) => appendToConversation(ctx, entry),
  account: (action, ctx) => connectedAccount(ctx, action),
});
```

Every binding receives `ctx = { request, signal, org, user, timeZone, now, key, setHeader }`:

- `identify(request)` returns `{ org, user }`, or null, which answers 401 before anything else runs.
- `signal` is the request's `AbortSignal`, so an aborted fill stops its lookups too.
- `timeZone` is the zone the request carried, the person's own, never the server's.
- A binding may throw a `Response`, such as a redirect to log in, and `createHandler` returns it unchanged.
- `setHeader` adds a header to the route's response, such as a refreshed session cookie.
- Without `classify` the offline matcher decides, without `write` the person fills the fields, without `generate` the route answers 501 and no view is built, and without `pick` or `style` a tool with no card gets the usual part for each field or a neutral look.
Each may also return null to decline, for instance when an org's data settings do not allow that model provider, with the same result.
- `context` answers what is around an action, from the query its config computes (see What is around an action).
The query comes from the browser, so the binding treats it the way a lookup treats its query: it answers only what this person may see, as the app's own screens would.
- `record` writes what ran, the message and the action's result, into the app's conversation, so the agent's next turn knows it happened.
- `account` names the account the action will act as, which the card shows.
Where a connection belongs to an org rather than the person, that is the org's account.
- `observe` receives the shadow run's events, which carry no text (see Calibrating, and the shadow run).
- `effects` looks up what an action really costs and who it really reaches, and overrides the config's own `effects`.
- `undo` puts back what a run did, from the run's key.
- `allowances` stores the person's limits and counts what has been used.
`reserve` checks a limit and adds one use in a single atomic step.

### Guarding the route

`createHandler` rejects a request before any model or binding call unless `identify` returns an org and a user, its `Content-Type` is `application/json`, and its `Origin` is one the app listed.
A `rateLimit` binding is checked on every op.
The default allows a fixed number of each op a minute per person, in memory, and an app with more than one server passes its own.
`run` also requires:

- that the action is allowed for this person, through an optional `allowed(action, ctx)` binding, where an app can also check the tools enabled for the agent the composer is talking to;
- that `fields` validate on the server against the action's fields, whoever set them: the fill, a chip, or a drag;
- the card's idempotency key, passed to `run` as `ctx.key` and remembered in memory by default, so a double click runs once;
- a log line with the org, the person, the action and the account it acted as, through the app's logger.

### The config

```ts
// genui.config.ts
import { defineConfig } from "@kevinxu-cmd/genui-kit";

export default defineConfig({
  question: "What is the person asking the assistant to do?",
  none: "Too short, unclear, or none of these yet",
  thresholds: {
    model: { commitAt: 0.7 }, // for a model with no set of its own
    offline: { commitAt: 0.6 },
    models: { "<model id>": { commitAt: 0.74 } }, // from the online eval and the shadow run
  },
  actions: {
    send_email: {
      label: "Send an email",
      criterion: "Sending an email message to one or more people",
      examples: ["email nora the q3 deck", "email sam the notes from friday"],
      pins: ["send an email"],
      tool: "mail_send",                                // the exact name the app's agent calls the tool by
      fields: {
        to: { label: "To", kind: "entity", lookup: "contact", many: true, required: true },
        attachment: { label: "Attachment", kind: "entity", lookup: "file" },
        subject: { label: "Subject", kind: "text", required: true },
        body: { label: "Body", kind: "text", required: true },
      },
      parse: (text, { now, timeZone, locale }) => ({}), // optional: values read by code
      commitAt: 0.8,                                    // optional: overrides the model's commitAt for this action
    },
    create_event: {
      label: "Create an event",
      criterion: "Putting a new event on the person's calendar",
      examples: ["lunch with sam friday at noon", "an hour with maya tomorrow at 3"],
      tool: "calendar_create_event",
      fields: {
        title: { label: "Title", kind: "text", required: true },
        start: { label: "Starts", kind: "parsed", required: true },
        end: { label: "Ends", kind: "parsed", required: true },
        guests: { label: "Guests", kind: "entity", lookup: "contact", many: true },
      },
      parse: (text, { now, timeZone }) => readTimes(text, now, timeZone),
      contextQuery: ({ start, guests }) => (start ? { week: weekOf(start), guests } : null),
    },
  },
});
```

- The decision model sees each action's id as the option's name and its `criterion` as the option's definition, and both are wording.
Ids are plain words for what the action does (`send_email`), never codes, and renaming one is a wording change that needs the online eval.
`label` is what the person sees, and is never sent to a model.
- `examples` feed the offline matcher; `pins` are the app's core-action phrasings.
- A field's `kind` says who fills it: `parsed` by the action's `parse`, `entity` by a lookup binding and the person, `text` by the writer.
Any field can also be set by the person, in a chip or in a look-alike.
An `entity` field with `many: true` holds several values, and the `run` binding serialises them the way its tool expects.
- `parse` takes the time and the person's time zone as arguments, and never reads the clock itself.
- `contextQuery` is a pure function from the fields to the query the action's `context` binding answers, or null until the fields it needs are there.
It names only what the context depends on, such as the week and the guests, so a drag inside the week does not change it.
- `tool` is the exact name the app's agent calls the tool by, which is what previews are registered under.
- `effects(fields)` says what the action costs and who it reaches, and an action without it always asks.
`undo` is `"binding"` when the app supplies an undo, or `"not_needed"` when the action changes nothing.
`alwaysAsk` keeps an action with the person whatever they grant.
- `defineConfig` returns its argument typed and validates nothing, so validation never reaches the browser bundle.
`createHandler` and `genui eval` validate it with zod, and throw on any of these:
two actions with the same criterion;
more actions than the decision provider takes options, less one for `none` (the `classify` binding states its limit, 255 for TypeSafe);
a pin or a `tool` claimed by two actions;
an action named `none`;
an `entity` field whose `lookup` has no binding;
an action with a `contextQuery` and no `context` binding;
an action with `undo: "binding"` that has no `effects` or no `undo` binding;
an `effects` or `undo` binding for an action the config does not have;
an `effects` binding for an action whose config has no `effects`.

### The decision

Each pause in typing resolves in this order, first match wins:

1. **The person's own corrections**, in the browser before any request: the exact normalised text maps to an action, with source `"user"`.
2. **The app's pins**, also in the browser: a pin matches when the normalised text starts with the pin as whole words, and answers at once with source `"pin"`.
The model still runs when a key is set, and if it puts another action at or above `challengerOverride`, the card shows both as chips.
So a pin is a strong prior that only a very sure model can contest.
3. **The model**, on the server: one System One call with one `choice` question over every action plus `none`, through the `classify` binding.
The default calls TypeSafe with a 2.5s timeout and no retries.
4. **The offline matcher**, when there is no model, or no model answer has arrived for this message (a failure or a timeout).
It scores each action by word overlap between the text and the action's examples, pins and criterion, and turns the scores into probabilities with a softmax.
Once a model answer has arrived for a message, a later failure holds that answer rather than switching to the offline matcher, so the card cannot flip between sources mid-message.
The hold ends once the text has changed by more than `forcedChangeRatio` from the text the model answered, because a rewritten message is a new request.

A pin or a correction commits its action directly; the thresholds apply to model and offline answers only.
Every answer has the same shape, `{ action, probabilities, source, model }`, where `source` is `"user"`, `"pin"`, `"model"` or `"offline"`, and `model` is the id that answered.
So a debug panel and the eval can tell them apart.
TypeSafe also reports a `confidence`, which is a concentration statistic rather than the chosen option's probability.
It is kept for the debug panel and the eval, and never compared with a threshold.

Normalising is lowercase, trimmed, whitespace collapsed, and trailing punctuation dropped.

The default `classify` reads `TYPESAFE_API_KEY`, `TYPESAFE_BASE_URL` and `TYPESAFE_DEFAULT_MODEL` through `@typesafe-ai/sdk` 0.7, so another provider that serves System One is a change of base URL and model id.
The demo pins a model id the provider lists for its account, and `genui eval` prints the id it ran against.
`geminiClassifier()` asks Google's Gemini Decisions API over `fetch` instead, with `GEMINI_API_KEY`, and its answers carry the model id it asked for, `gemini-decision-2` unless told otherwise, because the API's response names none.

### The state machine

Ported from Shapeshift's `decide.ts` with its tests, changed to read only probabilities: `p1`, the top action's probability, and the margin `p1 - p2`.
Thresholds belong to whatever answered, because the offline matcher's numbers and a model's are not the same quantity, and neither are two models'.
`thresholds.models` holds a set for each model id an answer can carry, `thresholds.offline` is the offline matcher's, and `thresholds.model` is for a model with no set of its own, which `genui eval` warns is uncalibrated.
Shapeshift's values seed `thresholds.model`: `commitAt` 0.7, `chooseGap` 0.15, `chooseFloor` 0.25, `challengerOverride` 0.85, and a challenger that wins twice.
They were tuned on Shapeshift's own model and actions, so calibration starts from them and never ends there (see Calibrating, and the shadow run).

- `input`: nothing shown.
- `ghost`: a faint preview of the top action, below `commitAt`.
- `choose`: two chips when the top two are within `chooseGap` and both above `chooseFloor`.
- `committed`: the card, held until a challenger wins twice in a row or reaches `challengerOverride`.
A message replaced outright, rather than extended or shortened, starts over: its first answer decides.

Hysteresis decides what is shown; it never decides what is filled or run.

Picking a chip, or an action from the palette, is `force(action, text)`, and it holds until the text changes substantially.
`useComposer` is Shapeshift's `useIntent` generalised: debounced 120ms, abortable, stale-safe, with a cache in the browser.
It reaches the route through a `transport`.
The default posts to the mounted route, and the demo page's falls back to the offline matcher, stub bindings and recorded answers in the browser when its route cannot answer.

### The fill

A fill belongs to one pair of text and action, tracked in the browser.
It starts once the text has been still for 400ms, the answer for that exact text has arrived, and that answer's own action, not one hysteresis is holding, is the committed one: a pin, a correction, or a model or offline answer at or above `commitAt`.
Enter starts it at once, on the text as sent.
It runs on the server, in three steps:

1. **Code parses** the action's `parsed` fields with `parse(text, { now, timeZone, locale })`.
An optional [draft](https://github.com/kevxuUmich/genui-kit/blob/main/docs/proactive-ui.md) supplies editable defaults for unfilled fields.
The composer can show this proposal locally before the server answers.
2. **The writer** makes two calls in parallel: a short one that returns the words naming each `entity` field (`to: "nora"`, `attachment: "q3 deck"`), and one that writes each `text` field.
When the draft offers alternatives, the text call also selects one label from the supplied choices.
Only an exact match can apply the associated parsed values.
The default runs Claude Haiku 5.5 with thinking off (`thinking: { type: "disabled" }`, which Haiku 5.5 accepts at effort `high` or below, and which is left out for any other model, because Opus 5.6 and Sonnet 5.6 refuse it), a JSON schema built from the action's fields in `output_config.format`, its own deadline, and no retries.
3. **Code looks up** each named entity through its `lookup` binding, in parallel, as soon as the short call returns.
One candidate fills the field.
Several show as chips, each with its full detail (the address, the channel, the file's folder), ranked by code: an exact name match first, then words from the text found in a candidate's detail, then the binding's own order.
The person picks.
No model chooses among candidates in v1, because when a name matches two people the text rarely says which, and a confident pick would come from how the candidates happen to be worded.

Fields arrive as each step finishes, so the card fills in front of the person rather than all at once.
The rules that keep a fill honest:

- A lookup is cached by organization, person, lookup and query.
The writer cache also accounts for the action, text and any supplied choices, clock and time zone.
A keystroke aborts only the steps whose inputs it changed, and nothing computed for other text reaches the card.
- A force, a new committed action or a change of text aborts the fill, and its results are never merged into a card for another pair.
- Confirming, or sending to the agent, ends the composer's turn: every decide and fill in flight for it is aborted, and a late result is dropped.
- A field the person set by hand, in a chip or in a look-alike, is never overwritten.
Those fields belong to the card, not to one fill: when the text changes and the same action stays committed, the new fill fills around them, and when another action commits, they stay with the card it replaces.
- Every server-side cache key starts with the org and the person `identify` returned.
A fill's results are cached for one person only, and decisions may be cached within one org, never across orgs.
No cache is keyed by text alone.
- A writer that stops with `refusal` leaves its fields empty for the person.
A writer authentication error turns the writer off for the process, and is logged once.

### What is around an action

A look-alike shows what is around the action, because that is what the person judges it by: both people's busy times beside a new event, the rest of the board beside a new issue, the days left and the holidays beside a request for time off.
That is the action's context, and it reaches the browser the way a lookup does:

- The browser computes the action's `contextQuery` from the fields as they stand, and once it is not null, posts `{ op: "context", action, query }`.
The `context` binding answers with plain data.
- It asks again only when the query's value changes.
A query covers everything its look-alike can show, such as the whole week or the whole board, so moving the event inside the week never waits on the server, and adding a guest does ask again.
- Answers are memoised on the org, the person, the action and the query, aborted with the card, and a late answer for an old query is dropped.
- Until the first answer arrives, the look-alike draws itself without the context.
Confirm never waits on the context, because it informs the person and nothing the action writes depends on it: a person may book over a clash on purpose.
- An action with no `contextQuery` has no context, and its look-alike receives `undefined`.

### Enter, confirm, and the agent

- **Enter on a committed card** opens its confirm state at once, whether or not the fill has finished, and sends nothing.
Review, a button in the card, does the same for a pointer or a touch screen.
The text stays in the composer until the card is confirmed or sent.
Fields keep arriving, and Confirm is enabled when every required field has a value and no pick is open.
`required` can be a function of the other fields, for a field only some answers need, such as `required: ({ answer }) => answer === "no"`.
The card and the server both ask it, and a function that throws leaves the field required.
Enter again, or a click, confirms: `{ op: "run" }` calls the action's `run` binding, the card shows the result, and `record` writes it into the conversation.
- **Enter on a private, reversible action** runs it once every field has arrived, and the card shows a receipt with Undo.
Review always opens the card and never runs it.
An edit after Enter cancels running alone, and the card waits for a confirm.
- If Enter comes before the decision for the exact text has arrived, the card opens for the action it shows.
If the decision then puts another action on top, the card offers it as a chip beside the first.
- **Send to the agent instead**, a button in the card and Mod+Enter, sends the message to the agent with `{ action, fields, chosenBy }` attached.
Only a pick is "the action the person chose"; a pin or a model's answer is "the action the app suggested".
The fields reach the agent as data marked untrusted, through the app's own way of passing untrusted context, never as instructions.
It is a suggestion and not a forced tool call, because the agent may need to look things up first, and because forced `tool_choice` returns a 400 on several current Claude models.
- **Enter with no committed card** sends the message to the agent as usual, with nothing attached.
- **Esc**, or Dismiss in the card, dismisses the card for the rest of this message and sends nothing; the next Enter sends plain text.
- An open popover in the composer (mentions, commands) takes a key first, an Enter that commits IME composition never reaches the card, and Tab promotes a ghost to the card.
A key that a look-alike uses to edit, such as an arrow on a focused event, belongs to the look-alike while it has focus.

**The model proposes.
The card explains.
The user approves.
The server enforces.**

The ability to generate a card must never grant the ability to execute its underlying action.
If someone approves a $50 payment to Alex, that approval covers only the account, recipient, amount and currency they reviewed.
The app must verify the tool is still connected, check current permissions and limits, and compare the final call with the approved details before sending.
If the call changes, the app must ask again.

What the composer attaches to a message is a suggestion, and its fields are untrusted data.
When the agent calls a tool, the app passes the call to the gate, `createGate`, before anything runs.
The gate runs the call when it is private and reversible or inside a limit the person granted, and the app shows a receipt.
Otherwise it answers `ask` with its reasons, and nothing runs until the person confirms.
The app streams that answer to the browser and shows the call with `usePreview`.
The person can change the call in its preview first, the way they would in the tool.
It then runs through the route with their changes, never through the gate a second time, and the tool's result carries `changes`, each field's value before and after, so the agent's next turn works from what ran rather than from what it proposed.
A tool the app does not wrap with the gate is not checked.
Until an app wraps its tools, its previews arrive after the write, and its agent should propose rather than act, for instance by saving a draft.

### When an action needs the person

Decided on 2026-12-24, and built.
The contract is in [the agent limits design](https://github.com/kevxuUmich/genui-kit/blob/main/docs/superpowers/specs/2026-12-24-agent-limits-design.md).

The person keeps every significant decision, and agents act alone on what is clear and reversible.
An action is significant when it has monetary or social implications.

| The action is | What happens |
|---|---|
| Missing or invalid in any field | It asks, and names the field |
| Not described by the app | It asks |
| Marked `alwaysAsk` by the app | It asks, and no limit can cover it |
| Reversible, with no money and nobody else involved | It runs, with a receipt and Undo |
| Inside a limit the person granted | It runs, with a receipt that names the limit |
| Anything else | It asks, and says why |

- **Monetary** means the action spends, moves or commits money.
- **Social** means it reaches someone other than the person, or changes something they see or rely on.
- **Clear** means the request names the action and every required field has one value.
- **Reversible** means the app supplies an undo that puts things back, not only that the tool can delete, or the action changes nothing.
- **The app's code decides, from the action and its fields.**
An event with no guests affects only the person, and adding a guest makes it significant.
An action the app has not described needs the person.
- **The server applies the same rule when the action runs**, on both paths, because a check in the browser alone can be skipped.
The gate checks every call it is given.
A `run` the person did not confirm says so, and the server judges it again.
- **What the agent writes is a claim.**
The `effects` binding looks up the price and the people from the ids in the fields, and overrides what the config reads from them.
- **A failed lookup asks.**
Nothing runs because reading the effects or the limits broke.
A private, reversible action never reads the limits, so it still runs when their store is down.

The card is the one place for all of this.
It says why the action stopped, and it offers a narrow limit that would cover the call, such as letting an agent reorder one kind of socks for up to $20 each and $60 in total.

- Limits cover agents only.
A significant action the person typed still confirms, because that confirm is their decision.
- A limit names one action, who it may reach, the item it is for, a count and a window of days counted back from now.
A money limit also has a cap for each action and a total.
- `reserve` counts a use before the action runs, in one atomic step, so two agents at once cannot both take the last of a limit.
A key counts once however often it is tried.
A run that never started is released, one that may have run stays counted, and so does one that was undone.
- Granting goes through the route, behind the origin check and the person's session.
The gate cannot grant.
- A limit for the same action, item and people replaces the last one and starts its count again, so two totals never add up.
- The person can take a limit back at any time.

A granted limit is an `Allowance` in code, because `limit` already means a rate limit there.

By these meanings, two of the ten demo actions can run alone: the calculator, and an event with no guests, which has an undo.
Payments, trades and orders involve money, and a trade always asks.
A pull request review reaches its author, cannot be taken back, and always asks.
Emails, messages, time off and issues on the team's board reach other people.

### Views when no card fits

A message sent with no card can still ask for something to look at, such as "create a visualization for infectious diseases".
The app calls `generate` from its `onSend`, and the composer's state machine does not change.
Typing never starts a view.

- The model returns a title, up to six parts and a lead: one sentence with the main point.
A part is text, stats, bars, shares, line, table, compare, timeline, steps, amounts or flow.
It is a flat list, because the Claude API does not accept recursive schemas.
Parts with the same shape share one schema entry, because Claude Haiku 5.5 refuses a schema with one entry for each kind.
- The first part is a picture of the answer, and what the person wants to do decides which one.
Making something opens with amounts and steps, how something works with a flow, a trip with its days, and a broad subject with a chart.
- A flow is written as its arrows, one row for each, because Haiku broke 8 of 19 flows when it listed where each box leads, and none of 24 this way.
`flowRows` lays the arrows out in the browser, with at most three boxes across.
A flow whose arrows do not all join up, or with more than three boxes across, becomes a table.
- Code does the sums: the total time of a recipe, the width of each step in it, and the years between two events.
A time that code cannot read, such as "overnight", leaves the list without a total.
- The lead is written last, so it describes the data that is already there.
The server drops a lead that states a multiple over a chart, or says steadily when every line turns back, and the title stands in for it.
That check reads English only.
One row of a bar chart can be highlighted, and `arrange` clears the highlight when the lead does not name that row.
- `arrange` decides the layout in the browser, because Haiku left gaps when it chose which parts sit side by side.
Two small neighbors share a line, up to three days of a plan do too, and a figure or chart the view already shows is dropped.
While the view builds, a small part waits for the next one and a day waits for the days after it, so nothing moves once it is drawn.
That wait adds about 0.6s at the median before the first line appears.
- The server checks each part as it closes, drops one that breaks a limit, and streams the rest, so finished parts stay when a later one fails.
- The model returns no parts for small talk, questions about the app and requests for an action, and the message stays an ordinary message.
- A follow-up sends the last view with it, and the model returns the whole revised view.
- Nothing is looked up, so the app says under every headline that the view comes from the model, and the model is told never to name a source.
Figures can differ between two builds of the same request.
- A view does not act.
Sending, paying and booking stay with cards and the agent's tools.

### Corrections

Corrections are resolved in the browser, before the decide request, from the `CorrectionStore` that `useComposer` is given:

```ts
interface CorrectionStore {
  list(): Promise<{ text: string; action: string; savedAt: number }[]>;
  save(text: string, action: string): Promise<void>;
  remove(text: string): Promise<void>;
  subscribe?(listener: () => void): () => void;
}
```

- The default is `localStorage`, keyed by the org and the person.
An app that wants corrections on every device passes a store whose methods call its own API; the server never reads them.
- A correction is saved when the person confirms or sends after picking an action, not at the pick, under the exact normalised text sent, and only for text of three words or more.
- It matches that exact text only.
At most 200 are kept per person, the oldest dropped first, and `useCorrections` lists them so an app can let the person remove one.
- A store's `subscribe` tells every composer and `useCorrections` on the page when its list changes, so a correction saved or removed in one place holds in all of them at once.
The default store has it; a store without it is read when a composer mounts and after that composer's own saves.
- A pick clears the browser's cached decision for that text.

### Previews for tool calls

Which preview to show is a lookup, not a decision: the exact tool name the agent calls maps to a look-alike if the app registered one, otherwise to a card built from shared parts if the app uses `useDrawnCard`, or `FieldPreview`.

- **`FieldPreview`** renders the tool's name and icon, the action, the account it acts as, and one row per field that will be written, with before and after for an edit.
`fieldsFromSchema(jsonSchema, args)` builds the rows from the tool's parameter schema and the call's arguments, using each parameter's `title` or `description` as its label.
It takes a resolved JSON Schema; a caller holding an AI SDK schema passes `await asSchema(schema).jsonSchema`.
- A preview needs the tool's parameter schema in the browser.
An app whose browser does not have it serves it from a route, or adds it to the tool list it already sends.
- **Drawn cards** are for a tool with no look-alike.
The app resolves the tool and checks permission for the current user before displaying it and before running it.
The server calls `resolveTool` for each design and drawing and rejects requests that do not match the trusted definition.
Dynamic tools need no entry in `config.actions`.
The HTTP transport rechecks cached designs without calling models.
Only schema metadata goes to the models that pick the parts and the look.
A background list the parts cannot show well, such as code changes, starts as a plain list.
A model then draws that one piece, and the browser fills it in a frame that runs no scripts, checks it and keeps it for the next request.
The plain list stays if the piece fails.
[The shared card kit design](https://github.com/kevxuUmich/genui-kit/blob/main/docs/superpowers/specs/2026-12-30-shared-card-kit-design.md) lists what the check covers.
- **Look-alikes** are the app's own components, registered by tool name (see Look-alikes).
- Field values render as text; a look-alike that renders Markdown or HTML uses the app's sanitizer.
- A preview belongs before the action: in the card, or at an approval pause.
What a step did after it ran is a record, and is shown as one.

The composer and the tool call meet here: the card for an action with a `tool` is that tool's preview, filled by the card, and the same component shows again when the agent calls the tool.

### Look-alikes

A look-alike looks like the product the action acts in, and is edited the way that product edits.
It receives the same props wherever it is drawn:

```ts
interface LookAlikeProps<F extends JsonObject, C extends JsonValue> {
  fields: F;                         // the action's fields as they stand
  context: C | undefined;            // what is around the action, once it has arrived
  set: (patch: Partial<F>) => void;  // the person's own edit
  size: "card" | "panel";
  mode: "compose" | "approve" | "record";
}
```

- `fields` and `context` are plain JSON, typed from the config and from the context type the app declares beside its binding, so a function or an element in either is a type error.
- `set` is a hand edit: the fields it names are the person's from then on, the fill never overwrites them, and the context query is computed again.
A drag under way changes only the look-alike's own state, and calls `set` once, where it lands.
- `mode` is `compose` in the composer's card, `approve` at an agent's approval pause, and `record` once the action has run, when nothing can be edited.
- Every edit a pointer can make, a keyboard can make, and each is announced to screen readers.
Under reduced motion nothing slides, and an edit lands at once.

**The card and the panel.**
The card beside the composer and the panel beside the thread are two drawings of one card.
`useComposer` returns it, and the app draws it with `size: "card"` beside the composer and `size: "panel"` wherever its layout has a panel.
An edit in either is an edit to the one card, so the other shows it at once.
The card holds a compact editor that works alone, because the agent home, a phone, and any app without a panel have only the card; the panel shows the whole picture, the week or the board.
The panel holds the open card until it is confirmed, sent or dismissed.
Calendar drafts show the week as soon as the event card appears, so the person can check a suggested time while still typing.
Other actions keep the previous panel until review.

**At an agent's approval pause**, `usePreview(toolName, args)` returns the same props for the agent's arguments, with their own context, plus `changes`: each field the person changed, before and after, which the app returns with the tool's result.
It also returns `reasons`, why the call stopped, and `offer`, a narrow limit that would cover it.

### The eval

- `genui.eval.json` sits beside the config: phrasings that are in no action's examples, each `{ "text": "...", "expect": "send_email" }`, where `expect` may be `"none"` for text that should show nothing.
Every pin, alone and followed by words from the examples, is a case too.
Each action's own examples are run and reported separately, and never count toward passing.
- `genui eval` runs the cases through the offline matcher, and through the model with `--online`.
It prints each case's answer, top probability and margin over the runner-up, and the model id.
Online, it also reports the lowest `commitAt` at which no held-out case commits to a wrong action, which is the floor for that model's thresholds.
- The offline run goes in CI and checks answers only, because offline margins move with a softmax temperature that can be tuned to pass.
Margins are gated online, where a margin under `--min-margin` (default 0.15, Shapeshift's `chooseGap`) fails, because a thin margin is the next wording change's wrong answer.
The online run costs calls and is run by hand after a wording change.
- `genui.fill.json` holds messages with the fields expected after the fill, run online against stub lookups that return fixed candidates.
It reports per field whether the fill matched, it is run by hand after a change to the writer's prompts or model, and its pass rate goes in the report.

### Calibrating, and the shadow run

A model's thresholds are set from its answers on the app's own traffic, before any card is shown to the app's users.

- The online eval gives the floor: the lowest `commitAt` at which no held-out case commits wrongly.
- `useComposer({ shadow: true })` decides on every message as usual and shows nothing.
It posts each decision, and what the person then did (sent the message, or left it), to the route as `{ op: "observe" }`, which hands it to the `observe` binding.
An event carries the message id, the action, the probabilities, the source and the model id, and never the text.
- The app joins those events with the tool its agent called for the same message, which marks each card that would have committed as right or wrong; a message the agent answered without a tool counts as `none`.
The model's set is the lowest `commitAt` whose wrong-commit rate is under the app's own bar, such as one wrong card in two hundred, and never below the eval's floor.
- Cards turn on per org, behind the app's flag, once the wrong-commit rate at the chosen thresholds is under that bar.
A new model id starts in shadow again, because its numbers are not the old model's.

### Seams (hard requirements)

- **A2UI.** The decision result, the fill's result, an action's context, and every look-alike's input are plain data: an action id, `fields` and `context`, with no React elements or functions in them.
An edit is plain data too, a patch of fields.
That keeps a later `toA2UI(result)` a mapping, rather than a rewrite: an action to a catalog component, its fields and context to the data model, and an edit to the renderer's `action` message.
What would break this seam: a look-alike that reads anything other than its props, such as by fetching its own data, or a result carrying a component.
- **Models.** Every decision-model call goes through the `classify` binding, every writer call through `write`, every view through `generate`, every card's parts through `pick`, its look through `style` and every drawn piece through `draw`.
Each has a default, and only `src/server/typesafe.ts` and `src/server/claude.ts` import a model SDK, which lint holds.
Swapping Haiku 5.5 for another fast model, or TypeSafe for another System One provider, is a change to a binding, nowhere else.
- **Acting.** The package never calls a tool or reads an app's data itself; `lookup`, `context`, `run`, `record`, `account`, `effects`, `undo` and `allowances` are the app's bindings.
What would break this seam: tool code, or an app's credentials, inside the package.

### Credentials

Only the bindings genui-kit ships read credentials; an app that passes its own needs none of these.

| Variable | Read by | Without it |
|---|---|---|
| `TYPESAFE_API_KEY` | the default `classify` | the offline matcher decides |
| `TYPESAFE_BASE_URL` | the default `classify`, for another System One provider | TypeSafe's own endpoint |
| `TYPESAFE_DEFAULT_MODEL` | the default `classify` | the SDK's default model |
| `GEMINI_API_KEY` | `geminiClassifier()` and `geminiPicker()` | the offline matcher decides, and each field gets its usual part |
| an Anthropic credential: `ANTHROPIC_API_KEY`, or `ant auth login` on a developer's machine | the default `write`, `generate`, `style` and `draw` | `entity` and `text` fields are filled by hand, no view is built, and a card for an unknown tool looks neutral and keeps its plain lists |

The demo's hosted route holds its two keys as Worker secrets (see Models on the page).

### The repo

- `src/core`, `src/server`, `src/react` and `src/cli`, one layer per entry it exports, with lint holding the boundaries between them.
- `test/` in vitest, and `demo/`, the demo page and its route, which is also the repo's one example.
- `demo/cards/`, one folder per look-alike.
Each holds the card's logic as pure functions with their tests, such as snapping a drag to 15 minutes, finding clashes, counting the work days a range uses less its holidays, and moving an issue between columns, under a thin React component and the card's styles.
A folder imports only `@kevinxu-cmd/genui-kit` and its own files, which lint holds, so it copies into an app whole.
- `docs/add-a-look-alike.md`, the guide an adopter follows to add one, written before the cards and checked against them.
If a step in it means untangling a card from the rest of the demo, the card is wrong, not the guide.
- MIT, with Shapeshift's copyright notice kept on the files ported from it (`decide.ts`, `useIntent.ts`, `lru.ts`).
- Built with tsup to ESM and CJS, with declarations.
- GitHub Actions runs the typecheck, lint, the tests, the offline eval and the demo's build.
It also deploys the demo and its route as one Worker, once the repo's `DEPLOY` variable is `on`.

What this design states as a rule is a check, so it holds without anyone remembering it:

- `fields` and `context` are typed as JSON values, and a test round-trips every demo card's props through JSON.
- A test holds that a field the person set survives every later step of the fill.
- A browser test drives each card from the keyboard and checks that the same fields change as with the pointer.
- A browser test checks that generic tools keep product names out of the built assets and page text.
- The import fence around each folder in `demo/cards`.

## The demo page

See the [design system](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md) for visual tokens, interaction states and examples of each card.

Agent Home opens first.
The header switches between Agent Home and Chat Assistant in place, preserving each composer, card and history while the page is open.
The sidebar links to pending decisions, completed work, the conversation and the docs site.
It collapses on desktop and opens as a drawer on narrow screens.
Settings at the bottom of the sidebar let a visitor choose an appearance and enter a display name for a local demo profile.
That name stays in the browser and has no effect on the sample account used by tools.

### Two screens

**Chat Assistant** opens on a sample conversation about the Q3 review files.
The reply box sits at the foot of the thread, and the side panel lists files and tools used in the session.
Its scene: the person types "email nora the q3 deck and say I'll walk through it friday", and the card commits as soon as the name is in.
Enter opens it, and the right panel takes the same card at full size, the email as it will look in a mail app.
To shows two chips, Nora Lee and Nora Ortiz, each with an address, and the attachment, the subject and the message fill in, in the card and the panel at once.
The person picks Nora Lee and confirms, and the thread records that it was sent.

```
+--------+-----------------------------------+-------------------+
| ====   |  =========================        |  To   Nora Lee    |
| ===    |        ===================        |  Subj Q3 deck     |
| ====   |  ===============                  |  [Q3 deck.pdf]    |
|        |                                   |  Hi Nora, here is |
|        |  +- Send an email ------------+   |  the Q3 deck...   |
|        |  | To  (Nora Lee) (Nora Ortiz)|   |                   |
|        |  | Subject  Q3 deck           |   |                   |
|        |  |    Send to agent [Confirm] |   |                   |
|        |  +----------------------------+   |                   |
|        |  | email nora the q3 deck...  |   |                   |
|        |  +----------------------------+   |                   |
+--------+-----------------------------------+-------------------+
```

**Agent Home** shows a greeting, a composer, pending decisions, the workday agenda and completed tasks.
On wider screens the right panel shows activity, the current completion count, sample connections and available tools.
Its scene: three items in the feed need a decision, and each is already a card that says why it stopped.
One is a meeting moved to 10:30, shown in the event look-alike as before and after, where it could be dragged elsewhere.
Another is a reorder of socks, which offers a limit, and the third is a reply to Priya Shah, drafted in the mail look-alike.
The person confirms the move, and it leaves the feed.
Then they type "tell the team standup moved to 10:30" in the composer, and the channel-message card fills and runs.
A section below lists what the agent can do alone, with a control that simulates its next reorder and a way to take each limit back.
A focus hold has already run alone, and its receipt says it was done without asking and offers Undo.

```
+--------+-----------------------------------+-------------------+
| ====   |  ===============                  |  (o) =====        |
| ====   |  +----------------------------+   |  == == == ==      |
| ====   |  | tell the team standup...   |   |                   |
|        |  +- Post a message -----------+   |  =====            |
|        |  | #team  Standup is at 10:30 |   |  ====  =====      |
|        |  |    Send to agent [Confirm] |   |  ====  =====      |
|        |  +----------------------------+   |                   |
|        |  Needs a decision  3              |                   |
|        |  +- Move standup to 10:30 ----+   |                   |
|        |  | [calendar 10:00 -> 10:30]  |   |                   |
|        |  |       Ask agent  [Confirm] |   |                   |
|        |  +- Reorder socks ------------+   |                   |
|        |  | Stopped: it spends $16.99  |   |                   |
|        |  | [Let the agent] [Confirm]  |   |                   |
|        |  +- Reply to Priya -----------+   |                   |
|        |  | [mail look-alike, drafted] |   |                   |
|        |  |       Ask agent  [Confirm] |   |                   |
|        |  +----------------------------+   |                   |
+--------+-----------------------------------+-------------------+
```

### Ten actions to try

The sidebar’s quick actions and the Examples button in each composer insert these sample prompts.
Visitors can edit the prompt or type their own.

| Action | Suggestion | The card | The panel |
|---|---|---|---|
| `send_email` | email nora the q3 deck | To, the attachment, the subject and the message | the compose window |
| `post_message` | tell the team standup moved to 10:30 | the channel and the message | the channel, with the message in place |
| `create_event` | lunch with sam friday at noon | the day, and both people's day on a timeline, where the event drags and resizes and a clash shows | the week, both calendars |
| `request_time_off` | out dec 21 through jan 1 | From and To, and a month to sweep across, two where they fit, with the work days the range uses and the holidays it skips | the months around it, and who else on the team is out |
| `create_issue` | nora should fix the login redirect, high priority | the title, the description, its properties, and the board's columns to move it between | the board, with its issues |
| `calculate` | calculate 18% of 245 | the expression, a keypad and the live result | the same, with more room |
| `send_money` | venmo Alex $35 for dinner | who is paid, the amount and the note | the same, with more room |
| `trade_stocks` | buy $100 of Apple on Robinhood | buy or sell, the stock, and an amount in dollars or shares | the same, with more room |
| `buy_product` | buy a pair of socks from Amazon | the usual product, or up to three to compare | the products side by side from the start |
| `review_pull_request` | approve the rate limit PR | the description and the changed files on two tabs, then the comment and the review | every changed file, open |

The event, in the chat assistant, with the card and the panel showing the same event:

```
+------+-------------------------------+---------------------------+
| ==== |  ======================       |       Wed  Thu  Fri  Sat  |
| ===  |  +- New event --------------+ |  11   [  ]                |
|      |  | Lunch with Sam           | |  12           [Lunch]     |
|      |  | Fri 18 · 12 – 1pm        | |   1   [  ]                |
|      |  | Wed Thu [Fri] Sat        | |   2           [Demo]      |
|      |  | You  ---[ ]----[Demo]--  | |   3        [  ]           |
|      |  | Sam  [Busy]---[Busy]---  | |  You and Sam, all week    |
|      |  |        [Add to calendar] | |                           |
|      |  +--------------------------+ |                           |
|      |  | lunch with sam friday... | |                           |
|      |  +--------------------------+ |                           |
+------+-------------------------------+---------------------------+
```

### What is drawn, and how

- A quiet line next to the composer explains each decision, above it in Chat Assistant, where the card appears too.
That line gives the action, its probability, the margin and the source, live or offline, and opens into the fill's steps and their timings.
- The composer, chat messages and main card content use 14px text.
The workspace base stays at 13px for supporting text and controls.
The [card footer](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#right-aligned-card-actions) places Dismiss on the left and the primary action at the far right.
- The transparent header progressively blurs content as it scrolls behind the controls.
Increased contrast and reduced transparency preferences replace the blur with a solid surface.
- Mail, team chat, calendar, leave and issue previews use generic labels and familiar tool icons.
The payment, trading, shopping and code review examples name Venmo, Robinhood, Amazon and GitHub and simulate every transaction.
- Each view starts with a message typed at a recorded human pace once its composer is on screen.
It then cycles through the other quick actions, highlighting each in the sidebar as the card opens, updates and confirms.
Playback pauses while the view or browser tab is hidden and returns to the opening scene after the last action.
A visitor can click into either composer and type their own message, or pick a suggestion, which stops the scene and drives the card.
- Below the width where the panel fits, the card is alone and carries the editor: one month instead of two, and the board scrolls sideways a column at a time.
- A visible control pauses the scenes, and under reduced motion each scene is one still frame, its card filled and ready to confirm, while typing still works.

### Models on the page

`demo.genuikit.dev` runs live: what a visitor types, and each suggestion they pick, is decided by the real decision model and filled by the writer, through a small hosted route.

- One Cloudflare Worker serves the built page as static files and mounts `createHandler` at `/api/genui`, the same code an app's route runs.
Its bindings are the demo's stubs: sample contacts, files, calendars, a team's time off and a board, and a `run` and a `record` that only write into the page, so nothing is ever sent anywhere.
- `identify` gives each visitor an id in a cookie, under one org, `demo`.
- The `rateLimit` binding uses Workers' rate limiting, per visitor and per IP address, each minute.
Its counts are kept per Cloudflare location and are approximate, so these limits are soft.
- A Durable Object counts the day's model calls, by UTC day, and the route answers 429 once the day's cap is reached.
The caps are Worker variables, and a cap of 0 turns the live path off without a change to code.
- The provider accounts carry spend limits of their own, where the provider offers one, as the backstop.
- A message is at most 300 characters, and the route answers only the demo's actions.
- The keys, `GEMINI_API_KEY` or `TYPESAFE_API_KEY` to decide (Gemini when both are set) and `ANTHROPIC_API_KEY` to write, are Worker secrets, and the deploy token is a secret of the repo's CI.
- The scenes replay recordings whether or not the route is live, because they loop; only what a visitor types or picks calls a model.

When the route cannot answer, at a limit, at the cap, on an error or a timeout, the page does what its static build does.
The cap keeps the page on that path for the rest of the visit; a limit, an error or a timeout, for that message only.
The offline matcher decides, dates and times are read by code, and each suggestion replays answers recorded from the real models, labelled as recordings with the model ids and the date.
A recording keeps the decision, its scores in whole percents, and the writer's words, and its dates are read again by code at each visit, so "friday" is always the coming Friday.
A message a visitor types then fills its parsed fields only, and the visitor fills the rest.
The line next to the composer always says which answered, and that what a visitor types is sent to Google or TypeSafe, and to Anthropic, to decide and fill the card.
The route keeps no text and logs none.

Run locally with keys (`npm run demo`), the same page calls the real models through a dev-server route that mounts `createHandler`; without keys it is the static build.

Arithmetic is decided and filled in the browser, with no model call: a number alone suggests the calculator, and a math sign opens it.
A number that could be a date, such as `12/25`, only suggests it.

A message with no card builds a view, under its own cap of 300 a day.
At the cap the page replays the one recorded view and says why it cannot build another.

The budget is $0.50 a day for both providers together, at most about $15 a month.
At the price checked, Haiku 5.5 at $0.10 and $0.50 per million input and output tokens, a fill of two calls, about 2,000 tokens in and 300 out, costs about $0.00035, and Gemini Decision 2 at $0.10 per million input tokens, a decision of about 300 tokens, costs about $0.00003.
A view, about 3,200 tokens in and 350 to 600 out, costs about $0.0006.
The caps are 5,000 decisions, 300 fills and 300 views a day, about $0.15, $0.11 and $0.18, so a day at all three caps costs about $0.44.
A typed message asks for about one decision a letter, so 5,000 decisions cover about 120 messages.
TypeSafe's price per call has not been checked, so set the decision cap again before deciding with it.

Three ways to show it were considered.
A recorded video is cheapest, but nobody can type into it.
A static page with recorded answers costs nothing to run, but a message a visitor types fills only half its card, because no model names the people in it or writes its title.
A hosted route, chosen, fills whatever a visitor types, at the speed the design claims, for a bounded cost, and falls back to the static page.

### Where it lives

- `demo/` in the repo, built with Vite and React against the package in the workspace, and served at `demo.genuikit.dev`.
`npm run deploy` builds the live version and publishes it there, with the two keys already held as Worker secrets.
`npm run deploy:static` replaces it with the static version, which calls no model.
- It is the repo's one example, so it is also what "clone to running" is measured on.
The site's route guide shows it in Next, React Router and a Worker, in a few lines each.

## Adopting it in an app

What an app changes, from checking the design against real apps (the checks themselves are private):

- **A route**, kept a thin adapter that authenticates, validates and delegates, registered however the framework lists routes, and behind the app's feature flag at every layer the app flags.
- **Bindings**: `identify` from the app's session; a `lookup` per kind of thing a field names; a `context` per action whose look-alike shows what is around it, answering only what the person may see; a `run` per action; `record` and `account`; `observe` for the shadow run; and `classify` and `write` through the app's own model gateway where it has one, with the org and the person passed on.
- **Backend endpoints**, if the app's tools run only inside its agent today: one that runs a single action, and one that searches for candidates.
A candidate source may need a connection of its own, since contacts often live apart from mail.
- **The composer**: `useComposer`, with the composer's popovers and IME keeping their keys.
- **Previews**: the tool schemas served to the browser if it does not have them, and look-alikes registered by the exact names the agent calls.
A look-alike is the app's own calendar or board, or a card copied from `demo/cards` and restyled, as `docs/add-a-look-alike.md` walks through.
- **The gate** around each of the agent's tools that write, and an approval pause for the calls it stops, which runs the call with the person's edits and returns `changes` with its result.
- **Limits**, if agents may act alone: `effects` for each action, an `undo` for each one that can be put back, and a store whose `reserve` is atomic.
- **A shadow run** before any card is shown, to set the model's thresholds from the app's own traffic.
- **Node 22 or newer** on the server.
- **Styling**: the parts styled with the app's own tokens, under its own lint.

## Measurements for the report

- Clone to the demo running: a script times a fresh clone into an empty directory, with an empty npm cache and the repo's pinned Node, to the first committed card.
Three runs, median reported.
- Install to the first committed card in a real app's composer, with one action configured.
An app that cannot be run reports the time to a passing render test, and says it is not comparable.
- Adding one look-alike by following `docs/add-a-look-alike.md`: a card copied from the demo into a real app and restyled, timed, with the steps that took longest.
- The composer's timings, over messages typed by a script that replays recorded keystroke timings, never pasted: at least 50 messages, three runs each.
Reported at the median and the 90th percentile: each step of the fill, the time from Enter to Confirm enabled, and the share of fills already complete at Enter.
Scripted runs never confirm unless the `run` bindings point at sandbox accounts.
- The fill eval's pass rate.
- The shadow run's wrong-commit rate at the chosen thresholds, per model id, with how many messages it covers.
- The hosted route: model calls and cost a day, and how often a visitor reached a limit or the day reached its cap.
- What each app changed: files and lines, and what each change is for.

The report names the apps it was measured in, so it is private; the demo's numbers go in the README.

## Left to the builder

- The offline matcher's tokenising and softmax temperature, tuned so the demo's held-out eval answers correctly offline.
- `FieldPreview`'s slot and `className` API, as long as it carries no styles of its own.
- The look-alikes' markup and the panel's views in the demo, the suggestions' wording, the width below which the panel is not drawn, and the scenes' script and timing.
- How `useComposer`'s card hands a look-alike its props, as long as the props are `LookAlikeProps`.
- The writer's two prompts, and its effort level within what keeps thinking off.
- The exact debounce, idle wait, cache sizes, timeouts and rate limits, starting from Shapeshift's 120ms, 300 entries and 2.5s, and a 400ms idle wait before a fill.
- The hosted route's per-minute limits, the visitor cookie's lifetime, and the caps' starting numbers, within the budget in the calls below.

## Sources and what was checked

Checked on 2026-12-14 by reading the code, the package or the page:

- Shapeshift at `5e24166` (github.com/anishfn/shapeshift, MIT): its thresholds in `src/lib/decide.ts`, which compares TypeSafe's `confidence` with them; its hook's 120ms debounce and 300-entry cache; its client's 2.5s timeout with no retries; and its API route's cache, keyed by text alone, which this design does not copy.
- `@typesafe-ai/sdk` 0.7.0 on npm: accepts `baseURL`, reads `TYPESAFE_API_KEY`, `TYPESAFE_BASE_URL` and `TYPESAFE_DEFAULT_MODEL`, and declares Node 22 or newer.
Shapeshift pins `^0.6.0`.
- github.com/kevxuUmich/typesafe-computer-use: the 255-option `Choice` ceiling as `MAX_OPTIONS` in `config.py`, which is the repo's own statement and was not checked against the API.
Its README gives Jev's 0.13 to 0.38s of model latency for one decision on about 4,900 input tokens, and says confidence measures concentration.
- Google's Gemini Decisions API, from its AI Studio and Cloud documentation on 2026-12-17: `POST https://generativelanguage.googleapis.com/v1beta/decisions` with the key in `x-goog-api-key`; a `choice` question takes 2 to 255 criteria and answers probabilities over them that sum to 1, with `confidence` the winning probability again, so the classifier leaves it out; the response names no model; and no option is built in for none of them, so `none` is sent as a criterion of its own.
Its documentation says thresholds set on Gemini Decision 1 do not carry over to 2, and that adding questions to a request can shift the answers slightly.
- Claude models and API behaviour, from Anthropic's Claude API skill: `claude-haiku-5-5` at $0.10 / $0.50 per million tokens; thinking on by default, with `disabled` accepted at effort `high` or below; structured outputs through `output_config.format`; and forced `tool_choice` returning a 400 on Claude Opus 5.5 and Sonnet 5.5.
- A2UI 1.0, read at a2ui.org/specification/v1.0-a2ui/, though the page was cut off before its last part.
The server sends `createSurface`, `updateComponents`, `updateDataModel` and `deleteSurface`; the renderer sends `action`, among others; catalogs are JSON Schema with `protocolVersion: "1.0"`; and components bind to a separate data model by JSON Pointer, which suits the A2UI seam as written.
- arXiv 2609.26758, "Type-Safe Is Not Error-Free: Typed Decision Models Follow the Option Name, Not the Definition Bound to It".

Checked on 2026-12-15:

- Cloudflare's Workers rate limiting binding takes a period of 10 or 60 seconds and keeps its counts per location, approximately: developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- SQLite-backed Durable Objects run on the Workers Free plan: developers.cloudflare.com/changelog/post/2025-04-07-durable-objects-free-tier/
- pstack (github.com/cursor/plugins, `pstack/`): its design guide's "write the README first" for shared code, and its Boundary Discipline principle, are the source of the guide written before the cards and of the cards' logic kept apart from their components.

Read in docs, not verified with a call:

- Telnyx serves System One at a TypeSafe-compatible path, takes 2 to 64 options per `choice` and its own model aliases, and says its calibration differs: developers.telnyx.com/docs/inference/decision-models
- System One from other providers (Databricks, Ollama, Laya): docs.spring.io/spring-ai/reference/api/decision/systemone-decision.html
- The wider landscape (MCP Apps, AG-UI, json-render): d4b.dev/blog/2026-03-20-agentic-ui-comparing-ag-ui-mcp-ui-and-a2a-protocols
- The problem as practitioners put it: Ian Lapham's post above, and the post it quotes, x.com/southpolesteve/status/2125676306591318299

Not measured yet: the writer's latency, the fill as a whole, and TypeSafe's price per call; all three go in the report.

## Decisions from the original review

The review on 2026-12-15 settled the following questions for the initial release.

### Review and execution

- Enter opens the card immediately so the user can review it while fields load.
  Confirm runs the action once the fields are ready.
- Users resolve ambiguous matches themselves.
  The first version has no model review of completed cards or automatic execution.
- Dragging, picking and moving count as manual edits.
  Preserve these edits through later fills and pass them to the tool.
- An agent can propose a tool call for editing.
  Execute the approved arguments and report changes to the agent.

### Matching and model access

- Match pins at the start of a message.
  A strong competing prediction can offer the user a choice.
- Save exact-phrase corrections in the browser on confirmation or send.
- Use bindings for model calls so apps with their own gateway can omit both the TypeSafe and Anthropic SDKs.
- Calibrate each model with online evaluation and a shadow run before showing suggestions to users.

### Cards and context

- Compute a context query from the fields and pass it to the app's context binding.
  A future A2UI integration would need to carry both fields and context.
- The compact card works on its own.
  Where space permits, the panel shares the same fields through review and confirmation.
- Keep each demo card in a folder that an app can copy.
  Separate pure logic from rendering and document the integration steps.

### Original demo scope

The initial proposal covered email, team messages, calendar events, time off and issues in Chat Assistant and Agent Home.
Both screens used simulated tools.
The hosted route design called for a Cloudflare Worker with per-visitor and per-IP limits, a daily model budget of $0.50 and an offline fallback using the matcher and recordings.
Later releases added a calculator, payments, trades and orders.

### Changes approved on 2026-12-24

Private, reversible actions that cost nothing can now run without a second confirmation.
Users can also grant limits for specific agent actions from the card.
The package evaluates the effects declared by the app using the rules in “When an action needs the person”.
The app stores the limits and routes its tools through the gate.
