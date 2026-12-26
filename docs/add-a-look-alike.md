# Add a look-alike

A look-alike is the card a person confirms, drawn the way the product it acts in draws that thing: a compose window for an email, a channel for a message.
This guide adds one to an app by copying one of the demo's cards.
An app that already has the component, such as its own calendar or board, registers that instead, from step 4.

Each card in `demo/cards/` is a folder that imports only React, genui-kit and its own files, and lint holds that, so the folder copies into an app whole.
If a step below means untangling a card from the rest of the demo, the card is wrong, not the guide, and that is a bug to fix in the card.

See the [design system](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md) for visual tokens, interaction states and examples of each card.

## What a card folder holds

| File | What it is |
|---|---|
| `logic.ts` | The card's fields and context types, and its logic as pure functions, `describe` among them |
| `logic.test.ts` | The tests for that logic |
| `Card.tsx` | The look-alike, `Card`, which draws the card, or the panel view at `size: "panel"` |
| The panel view | `Card.tsx` in the mail card, `Channel.tsx` in the message card |
| `parts.tsx` | The editors the card and its panel view share |
| `fixture.ts` | `fixture`, sample fields and context as plain JSON, for the harness and the tests |
| `card.css` | The card's styles, which read only the variables mapped in its first rule |

The examples below use the message card, `demo/cards/message/`, because it shows what is around the action.
The mail card, `demo/cards/mail/`, has no context, so it skips steps 2 and 3.

## 1. Copy the folder

Copy the whole folder into the app, next to its other components, and keep its files together.
It needs `react` and `@kevinxu-cmd/genui-kit`, and its tests need `vitest`.

## 2. Declare the card's context type beside the app's context binding

The card's `logic.ts` exports the shape it draws from, here `MessageContext`:

```ts
export type Recent = { author: string; text: string; at: string };
export type MessageContext = { channel: string; members: number; recent: Recent[] };
```

Import that type where the app answers the action's context, and return it, so the binding and the card cannot drift apart.
In the demo that is `channelContext` in `demo/src/data/messages.ts`:

```ts
import type { MessageContext } from "../../cards/message/logic";

export function channelContext(query: JsonValue, now: Date): MessageContext | null {
  // read the channel and its recent messages, only what this person may see
}
```

## 3. Add the action's contextQuery and binding

The card's `logic.ts` also exports the query its context depends on, `channelQuery`, which is `{ channel }` once a channel is set and null until then.
Give it to the action in the config, as `demo/src/genui.config.ts` does:

```ts
import { channelQuery } from "../cards/message/logic";

post_message: {
  label: "Post a message",
  tool: "chat_post_message",
  contextQuery: channelQuery,
  // criterion, examples and fields as before
},
```

Then answer it in the route's bindings, keyed by the action, as `demoBindings` in `demo/src/bindings.ts` does:

```ts
context: { post_message: (query, ctx) => Promise.resolve(channelContext(query, ctx.now)) },
```

The composer asks again only when the query's value changes, and the card draws without its context until the first answer arrives.

## 4. Register the card under the tool's exact name

Register the card by the action's `tool`, the exact name the app's agent calls the tool by, so the same card shows in the composer and at the agent's approval pause.
The demo's registry is `lookAlikes` in `demo/src/look-alikes.ts`, built with `lookAlike`:

```ts
import { Card } from "../cards/message/Card";
import { describe } from "../cards/message/logic";

export const lookAlikes: Record<string, LookAlike> = {
  chat_post_message: lookAlike(Card, describe),
};
```

Draw the registered card where the app draws a card, with the props `useComposer` returns for it, and fall back to `FieldPreview` for a tool with none:

```tsx
const lookAlike = lookAlikes[tool];
return lookAlike ? <lookAlike.Card {...card.props} size="card" /> : <FieldPreview toolName={card.label} schema={schema} args={card.props.fields} />;
```

`CardFrame` in `demo/src/screens/CardFrame.tsx` is the demo's version: it adds the card's label, the account, the chips for open picks, Review, Confirm, Undo, Send to agent and Dismiss, the result, and one polite live region that reads out `describe` for each edit.

## 5. Restyle card.css with the app's tokens

The first rule in `card.css` maps each variable the card reads to a token, with the demo's value as the fallback:

```css
.msg {
  --msg-ink: var(--ink, #14110f);
  --msg-line: var(--line, rgb(20 17 15 / 0.1));
}
```

Point each one at the app's own token, and leave the rest of the file alone, since it reads only these variables.
The class names all start with the card's own prefix, `msg-` here and `mail-` in the mail card, so they do not meet the app's.

When separating fields, follow the [inset divider pattern](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#inset-dividers).
Check that both ends align with the content in the card and the panel.
Use [14px text for the draft](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#typography-and-spacing) and keep the [right-aligned actions](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#right-aligned-card-actions) in the shared footer.

## 6. Run the card's logic tests

In this repo, `npx vitest run demo/cards/message` runs them.
In the app, its own test runner runs the copied `logic.test.ts` unchanged, since it imports only `vitest` and the card's own files.

## What a card does

- It reads only its props, `LookAlikeProps`: the fields, the context, `set`, the size and the mode.
It fetches nothing, so the card stays plain data in and plain data out.
- It calls `set` once for each edit the person makes, and a drag calls it once, where it lands.
A field `set` names is the person's from then on, and the fill never writes over it.
- A field the person is in keeps what they see while a fill arrives for it, and the fill's value lands when they leave the field, unless they typed.
- Every edit a pointer can make, a keyboard can make: a recipient's remove button takes Backspace as well as a click.
- `describe(patch, fields, context)` returns the sentence read out for an edit, such as "Removed Sam Rivera", from the patch, the fields before it and the card's context.
The event card's reads the new day and times and, once both calendars are in, the clash: "Friday, December 18, 12:45 to 1:45 PM. Overlaps Sam's busy time."
It returns an empty string for typing, which a screen reader already echoes.
- `mode: "record"` draws what ran, and edits nothing.
- Under reduced motion nothing slides, and an edit lands at once.

## Files and exports this guide uses

| Where | Exports |
|---|---|
| `@kevinxu-cmd/genui-kit` | `Candidate`, `FieldsOf`, `JsonObject`, `JsonValue` |
| `@kevinxu-cmd/genui-kit/react` | `FieldPreview`, `LookAlikeProps`, `useComposer` |
| `demo/cards/<kind>/logic.ts` | `describe` |
| `demo/cards/<kind>/Card.tsx` | `Card` |
| `demo/cards/<kind>/fixture.ts` | `fixture` |
| `demo/cards/message/logic.ts` | `MessageContext`, `MessageFields`, `channelQuery` |
| `demo/cards/mail/logic.ts` | `MailFields` |
| `demo/src/data/messages.ts` | `channelContext` |
| `demo/src/bindings.ts` | `demoBindings` |
| `demo/src/look-alikes.ts` | `LookAlike`, `lookAlike`, `lookAlikes` |
| `demo/src/screens/CardFrame.tsx` | `CardFrame` |
