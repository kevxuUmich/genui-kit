# Add a look-alike

A look-alike is a React card that borrows the layout and controls of the app where an action runs.
For example, the message card shows a draft alongside recent posts in the destination channel.

This guide uses `demo/cards/message/`.
Each card folder contains its own controls, styles and tests.
Lint limits imports to React, genui-kit and local files so you can copy the whole folder into your app.
If you already have an editor, skip to step 4 to register it.

See the [design system](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md) for visual tokens and interaction states.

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

Steps 2 and 3 load the channel's recent messages.
Skip them for cards that need no extra context, such as `demo/cards/mail/`.

## 1. Copy the folder

Copy the whole folder into the app, next to its other components, and keep its files together.
It needs `react` and `@kevinxu-cmd/genui-kit`, and its tests need `vitest`.

## 2. Share the context type

The message card exports `MessageContext` from `logic.ts`.

```ts
export type Recent = { author: string; text: string; at: string };
export type MessageContext = { channel: string; members: number; recent: Recent[] };
```

Use the same type as the return value of your context lookup so TypeScript catches changes on either side.
The demo defines `channelContext` in `demo/src/data/messages.ts`.

```ts
import type { MessageContext } from "../../cards/message/logic";

export function channelContext(query: JsonValue, now: Date): MessageContext | null {
  // read the channel and its recent messages, only what this person may see
}
```

## 3. Load recent messages

The `channelQuery` function in `logic.ts` returns `null` until the user selects a channel, then returns `{ channel }`.
Set it as the action's `contextQuery` in your config, as in `demo/src/genui.config.ts`.

```ts
import { channelQuery } from "../cards/message/logic";

post_message: {
  label: "Post a message",
  tool: "chat_post_message",
  contextQuery: channelQuery,
  // criterion, examples and fields as before
},
```

Register the server lookup under the action ID.
The demo does this in `demo/src/bindings.ts`.

```ts
context: { post_message: (query, ctx) => Promise.resolve(channelContext(query, ctx.now)) },
```

Render the draft while the first lookup is pending.
The composer requests fresh context only when the query value changes.

## 4. Register the card by tool name

Use the exact `tool` name your agent calls so the same card works for drafts and approvals.
The demo creates this registry in `demo/src/look-alikes.ts`.

```ts
import { Card } from "../cards/message/Card";
import { describe } from "../cards/message/logic";

export const lookAlikes: Record<string, LookAlike> = {
  chat_post_message: lookAlike(Card, describe),
};
```

When the main button's words depend on the fields, add a `confirm(fields, context)` to the entry, as the pull request card does.
It returns the button's `label`, and `ready: false` keeps the button off.

Pass `card.props` from `useComposer` to the registered component.
For tools without a card, show the arguments with `FieldPreview`.

```tsx
const lookAlike = lookAlikes[tool];
return lookAlike ? <lookAlike.Card {...card.props} size="card" /> : <FieldPreview toolName={card.label} schema={schema} args={card.props.fields} />;
```

The demo's `CardFrame` in `demo/src/screens/CardFrame.tsx` adds the label, account, unresolved choices, action buttons (including Undo when available) and result.
A single polite live region announces edits using `describe`.

## 5. Map the CSS variables

The first rule in `card.css` maps the card's variables to theme tokens and supplies fallback colors.

```css
.msg {
  --msg-ink: var(--ink, #14110f);
  --msg-line: var(--line, rgb(20 17 15 / 0.1));
}
```

Change these mappings to use your app's tokens.
The remaining rules read the mapped variables and use a separate class prefix for each card, such as `msg-` or `mail-`.

When separating fields, follow the [inset divider pattern](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#inset-dividers).
Check that both ends align with the content in the card and the panel.
Use [14px text for the draft](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#typography-and-spacing) and keep the [right-aligned actions](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#right-aligned-card-actions) in the shared footer.

## 6. Run the card's logic tests

Run `npx vitest run demo/cards/message` in this repository.
You can also run the copied `logic.test.ts` in your app with Vitest.

## Card behavior

- Render from `LookAlikeProps`, including fields, context, `set`, size and mode.
  Fetch data outside the card.
- Call `set` once per edit, or once on drop for a drag.
  The composer preserves edited fields during later fills.
- If a fill arrives while a field has focus, wait until blur to display the new value.
  Discard it if the user typed in the field.
- Support every pointer action from the keyboard.
  For example, let Backspace remove a recipient.
- Use `describe(patch, fields, context)` to announce changes such as “Removed Sam Rivera”.
  Pass the fields as they were before the edit.
  For a calendar drag, announce the new day and times and any conflict with the guest's schedule.
  Return an empty string for typing because screen readers already echo it.
- In `record` mode, display submitted values as read-only.
- With reduced motion enabled, show changes immediately without sliding.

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
