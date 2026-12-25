# What agents may do alone: the rule, receipts and limits

Implements "When an action needs the person" in `docs/design.md`.

## Why

genui-kit is an operator's interface: one card through which a person directs agents and keeps every significant decision.
Today every action confirms, so an agent asks as loudly about a private calendar hold as about a payment.
People who are asked about everything stop reading.
The confirm has to be rare enough to mean something, and the person has to be able to widen or narrow what runs without one.

## What the person sees

**An action that stops, and why.**

```
Reorder crew socks                              Amazon
Crew socks, 6 pairs · Black cotton              $16.99
Stopped because it spends $16.99.

[ Let the agent reorder these ]      Ask agent  [Confirm]
```

**Granting a limit, on the same card.**

```
Let the agent reorder Crew socks, 6 pairs
Up to [$20] each   [$60] in total   every [30] days
At most [10] times

                              Cancel  [Confirm and allow]
```

**A receipt for something that ran alone.**

```
v  Reordered crew socks          $16.99
   Ran inside your limit: $33.98 of $60 used
v  Held 2:00 to 3:00 for focus time
   Private and easy to undo                    [Undo]
```

**Every limit in one place.**

```
What your agent can do alone
Reorder Crew socks, 6 pairs   up to $20 each
$33.98 of $60 used, 2 of 10 times, 30 days      [Take back]
```

**Outside the limit, it stops again.**

```
Stopped because it would pass your $60 limit.
```

## The rule

| The action is | What happens |
| --- | --- |
| Missing or invalid in any field | It asks, and names the field |
| Not described by the app | It asks |
| Marked `alwaysAsk` by the app | It asks, and no limit can cover it |
| Reversible, with no money and nobody else involved | It runs, with a receipt and Undo |
| Inside a limit the person granted | It runs, with a receipt that names the limit |
| Anything else | It asks, and says why |

- **Money** means the action spends, moves or commits money.
- **Social** means it reaches someone other than the person, or changes something they see or rely on.
- **Reversible** means the app supplies an undo, or the action changes nothing.
- Limits cover agents only.
A significant action the person typed still confirms, because that confirm is their decision.
- A private, reversible action the person typed runs on Enter, once every field has arrived.

## Goals

- One rule, in the package, tested once, used by the browser to explain and by the server to decide.
- A limit holds under retries, two agents at once, and an agent that misreports a price or a recipient.
- The person can see every limit, what has been used, and take any of them back.
- An app that changes nothing keeps today's behaviour: an action with no `effects` always asks.

## Non-goals

- Running the agent's tools for the app.
The app calls the gate from its own tool code.
- A model judging whether something is significant.
- Counting past approvals to suggest a limit.
The card offers one every time, quietly.
- Comparing evidence from several sources, and ending an approval when a source changes.
Both come later.

## Anti-goals

- A limit created or raised by anything other than the person's own signed-in request.
- An "always allow" with no ceiling.
Every limit has a count and a window, and a money limit has a cap for each action and a total.
- A check that lives only in the browser.
- A receipt that hides that nobody approved it.

## Approaches

1. **The kit decides and the app stores.** Picked.
One tested rule for typed and agent actions.
A tool the app forgets to wrap is not checked.
2. **The app decides and the kit draws.**
The smallest change, but every app writes its own money rules.
3. **The kit runs the agent's tools.**
No tool can skip the check, but apps must reroute their agents.

## The contract

A granted limit is an `Allowance` in code, because `limit` already means a rate limit there.

### Core, `src/core/policy.ts`

`Effects`, `Party`, `Money`, `Allowance`, `AllowanceDraft`, `AllowanceStatus`, `Use`, `Reason` and `Verdict` are the types.
`judge` is the rule.
`effectsOf`, `checkEffects`, `invalidFields`, `covers`, `usedOf`, `fits`, `draftAllowance` and `checkAllowance` are its parts.
All of it is pure.

`ActionSpec` gains three optional keys:

- `effects(fields)` says what the action costs and who it reaches.
- `undo` is `"binding"` when the app supplies an undo, or `"not_needed"` when the action changes nothing.
- `alwaysAsk` keeps an action with the person whatever they grant.

### Server

```ts
type Bindings = {
  effects?: Record<string, (fields: JsonObject, ctx: Ctx) => Promise<Effects>>;
  undo?: Record<string, (key: string, ctx: Ctx) => Promise<void>>;
  allowances?: AllowanceStore;
};
type AllowanceStore = {
  list(ctx: Ctx): Promise<AllowanceStatus[]>;
  save(allowance: Allowance, ctx: Ctx): Promise<void>;
  remove(id: string, ctx: Ctx): Promise<void>;
  reserve(use: Use, ctx: Ctx): Promise<"held" | "total" | "times" | "gone">;
  release(key: string, ctx: Ctx): Promise<void>;
};
function memoryAllowances(): AllowanceStore;

type GateCall = { tool: string; args: JsonObject; key: string; who: Identity; request: Request; timeZone: string; signal?: AbortSignal };
type GateAnswer =
  | { status: "ran"; action: string; key: string; result: JsonValue; allowance: Allowance | null; undo: boolean }
  | { status: "ask"; action: string | null; reasons: Reason[] }
  | { status: "refused"; action: string }
  | { status: "failed"; action: string; key: string; error: string; mayHaveRun: boolean };
function createGate(config: GenuiConfig, bindings: Bindings): (call: GateCall) => Promise<GateAnswer>;
```

- **The `effects` binding overrides the config's.**
The agent writes the fields, so a price or a recipient in them is a claim.
The binding looks up what the fields only claim, from the ids in them.
- **`reserve` is one atomic step.**
It checks that the allowance still exists, counts the uses inside its window and adds this one, or refuses.
A key counts once however often it is tried.
- **A run that never started is released.**
One that may have run stays counted.
An undone one stays counted too.
- **The gate cannot grant.**
Granting is a route op, behind the origin check and the person's session.
- **One limit for one thing.**
A grant for the same action, item and people replaces the last one and starts its count again, so two totals never add up.
- **`allowed` is checked first**, as it is for a run.
- **A failure to read limits or effects asks.**
Nothing runs because a lookup broke.

The route gains four ops:

| Op | Request | Answer |
| --- | --- | --- |
| `allowances` | nothing more | `{ allowances: AllowanceStatus[] }` |
| `grant` | `allowance: AllowanceDraft` | `{ allowance: Allowance }` |
| `revoke` | `id` | `{ ok: true }` |
| `undo` | `action`, `key` | `{ ok: true }` or `{ ok: false, error }` |

A `run` request can carry `auto: true`, which means no person confirmed it.
The server judges it with no allowances and answers `{ ok: false, mayHaveRun: false, error, reasons }` when it should ask.
Without a store or an undo binding, those ops answer 501 `unsupported`, as `generate` does.

### React

```ts
type AllowanceTransport = {
  allowances(o: TransportOptions): Promise<AllowanceStatus[]>;
  grant(allowance: AllowanceDraft, o: TransportOptions): Promise<Allowance>;
  revoke(id: string, o: TransportOptions): Promise<void>;
  undo(request: { action: string; key: string }, o: TransportOptions): Promise<UndoAnswer>;
};
function useAllowances(options: { transport: AllowanceTransport; onError?: OnError }): {
  list: AllowanceStatus[];
  ready: boolean;
  grant(allowance: AllowanceDraft): Promise<Allowance | null>;
  revoke(id: string): Promise<boolean>;
  reload(): void;
};
```

- `fetchTransport` returns an `AllowanceTransport` too.
- `usePreview` returns `reasons`, and `offer`, a narrow limit that would cover this call.
It takes `reasons` from the gate and shows them until the person edits the call.
Until then the offer is sized by them too.
- `CardView` gains `reasons`, `runsAlone` and `undo` (`"none"`, `"ready"`, `"undoing"`, `"undone"` or `"failed"`).
- `Composer` gains `undo()`, and `act()`, which does what Enter does.
`review()` always opens the card and never runs it.
- An edit after Enter cancels running alone, and the card waits for a confirm.

## Demo

- Agent Home gains an approval to reorder socks, with its reason and the offer of a limit.
- After a limit is granted, a control simulates the agent's next reorder.
The first ones run alone and the one that would pass the total stops.
- A private focus hold has already run alone, with Undo.
- Trading stocks always asks.
- Everything stays simulated and local to the page.

## My calls, not discussed

- A window is a number of days counted back from now, not a calendar month.
- Every limit has a count, social ones included, so "reply to Priya" cannot become 500 emails.
- A limit is tied to the item as well as the price, so socks up to $20 does not cover anything up to $20.
- The offer rounds the price up to the next $5 and sets the total to three times that.
- Undo does not give back what a limit has used.
- Granting a limit for the same thing again replaces the last one and starts its count again.
Two limits side by side would let an agent spend both totals.
- The offer takes its price and people from the gate's reasons, so an agent cannot inflate the limit it suggests.
