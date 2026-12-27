# Design system

A person typing “email Dana the Q3 deck” needs to see which Dana will receive which file.
The composer shows how certain the app is about the action, then the card gives the person a place to check those details.

[Foundations](#foundations) · [Inset dividers](#inset-dividers) · [Composer](#composer) · [Action cards](#action-cards) · [Buttons](#buttons) · [Accessibility](#accessibility)

![An email draft with the Q3 deck attached and two possible recipients named Dana](design-system/committed.png)

The demo owns these styles.
The React package supplies behavior and unstyled parts that take the app’s class names.
For implementation steps, see [Add a look-alike](add-a-look-alike.md).

## Foundations

### Color

Use the role names in [tokens.css](../demo/src/tokens.css) so the same component adapts to both color schemes.
The two palettes below show the same variables in the same order.

| Light | Dark |
| --- | --- |
| ![Light surfaces, dark text and five tool colors](design-system/light.png) | ![Dark surfaces, light text and five tool colors](design-system/dark.png) |

| Role | Variables | Use |
| --- | --- | --- |
| Surface | `--bg`, `--surface`, `--surface-2` | Page, editable card, recessed area |
| Floating surface | `--surface-floating`, `--surface-floating-2`, `--line-floating` | Draft over the page, its recessed areas, its edge |
| Boundary | `--line`, `--line-2` | Internal separators and outer edges |
| Text | `--ink`, `--ink-2`, `--ink-3` | Content, supporting labels, metadata |
| Action | `--accent`, `--on-accent`, `--accent-soft` | Primary fill, its foreground and subtle emphasis |
| Status | `--ok`, `--warn` | Success and problems, paired with a text label |

Keep the tool color on the icon and relevant controls.
Reserve the strongest neutral contrast for the action the person can take next.

### Typography and spacing

Use `--sans` for labels, draft text and actions, and `--mono` for identifiers and keyboard hints.
The demo uses ABC Diatype and ABC Diatype Mono with system fallbacks.
Use 14px for the text people compose, read or need to verify.
Keep labels, controls and metadata compact so the draft has room to wrap.
Preserve larger type for event and issue titles, amounts and calculator results.

| Part | Type | Dimensions |
| --- | --- | --- |
| Composer and chat messages | 14px regular | 1.5 line height |
| Card title and main content | 14px, semibold title | 16px horizontal inset in the header and footer |
| Field labels and metadata | 12px to 13px | Keep secondary details close to their values |
| Button | 13px medium | 32px high, 12px horizontal padding |
| Suggestion | 13px medium, regular for a ghost | 36px high, 8px between icon and label |
| Button shortcut | 11px medium mono | Hidden when the frame is 460px wide or narrower |

### Inset dividers

Use a 1px `--line` divider between fields or choice groups when spacing alone leaves the grouping unclear.
Align both ends with the content margins in the card and its preview panel.
In the [email draft](../demo/cards/mail/card.css), the lines below To and Subject follow the message body’s 14px inset.
The [shared choice rows](../demo/src/screens/card-frame.css) use the same 16px inset as their labels.

Put the border on a row inside the padded content area, or give the row inline margins that match the text inset.
Keep the divider in place when text wraps or a field receives focus.
Reserve full-width rules for boundaries such as a card header or footer.

### Corners and depth

| Token | Value | Example |
| --- | --- | --- |
| `--radius-xs` | 4px | Keycap |
| `--radius-sm` | 8px | Touch button |
| `--radius-md` | 12px | Grouped surface |
| `--radius-lg` | 16px | Composer and card |
| `--radius-full` | 999px | Suggestion pill |
| `--radius-button` | Full, small on coarse pointers | Footer action |

The [card frame](../demo/src/screens/card-frame.css) uses a thin border and a light shadow in the feed.
Use [`--shadow-floating`](../demo/src/tokens.css) for drafts and suggestions.
Four layers concentrate the shadow at the card edge and soften it progressively with 2px, 4px, 8px and 16px blurs.
Negative spread on the outer layers keeps the shadow close to the card.
A shadow barely shows on a dark page, so a floating draft also takes a lighter surface and a stronger edge.
When a draft arrives, a neutral light runs once around its edge.
The light never loops, and it stays off under reduced motion.
The panel already has a boundary, so its frame drops the border and shadows.

## Composer

Anchor suggestions and drafts to the [composer](../demo/src/screens/Composer.tsx) without moving the feed or conversation.
On Agent Home, float the draft below the composer.
In Chat Assistant, float it above the composer.
When space is tight, let the card body scroll while the title and actions stay visible.
Use one of these presentations at a time.

### Input

Leave the slot empty while the request is unclear.
The Examples control offers a starting point without requiring a guess.

### Ghost

![A dashed Send an email suggestion with a Tab keycap](design-system/ghost.png)

Show a tentative match with a dashed edge.
Tab accepts it while the person can keep typing to refine the request.

### Choose

![Two solid buttons asking whether to send an email or post a message](design-system/choose.png)

When two actions are close, show both labels with equal emphasis.
A choice resolves the action without executing it.

### Committed and open

A committed decision shows the [draft at the top of this guide](#design-system).
Enter opens it for review.
A private action that can be undone runs on that Enter instead, once its fields arrive.
In this example the file is known, but the recipient still needs a choice.
The primary action stays disabled until the ambiguity is resolved.

![Dark theme email review with two recipient choices and a disabled Send an email button](design-system/review.png)

## Action cards

The [shared frame](../demo/src/screens/CardFrame.tsx) holds the tool identity, account, editable body, unresolved choices and footer.
Keep the card and panel connected to the same fields so edits in either view appear in both.
A tool preview uses the same visual language when an agent proposes an action.
For an unfamiliar tool, use a labeled row for each argument.

When an agent's call stops, say why on its card, and offer a limit when one would cover it.
When a call ran alone, leave a receipt that says nobody approved it, with Undo when there is something to put back.

| Tool | Color | What to show before confirmation |
| --- | --- | --- |
| [Mail](../demo/cards/mail/Card.tsx) | `--mail` | Recipient identity, subject, body and attachment |
| [Team chat](../demo/cards/message/Card.tsx) | `--team-chat` | Destination, audience and unsent message |
| [Calendar](../demo/cards/event/Card.tsx) | `--calendar` | Selected time against both schedules |
| [Time off](../demo/cards/time-off/Card.tsx) | `--time-off` | Range endpoints, working days and holidays |
| [Issue tracker](../demo/cards/issue/Card.tsx) | `--tracker` | Assignee, priority and position on the board |
| [Calculator](../demo/cards/calculator/Card.tsx) | `--calculator` | Expression, keypad and live result |
| [Venmo](../demo/cards/venmo/Card.tsx) | `--venmo` | Recipient, amount and note for a simulated payment |
| [Robinhood](../demo/cards/robinhood/Card.tsx) | `--robinhood` | Buy or sell order in dollars or shares with a sample price |
| [Amazon](../demo/cards/amazon/Card.tsx) | `--amazon` | The usual product with its last purchase, or up to three options compared by price, rating and arrival |

### Team chat

![An unsent standup update in the team channel with its member count](design-system/message.png)

### Calendar

![A lunch draft placed at noon against two schedules](design-system/event.png)

### Time off

![A selected range across December and January with holidays excluded from the total](design-system/time-off.png)

### Issue tracker

![A draft issue in the Todo column with two possible assignees](design-system/issue.png)

## Buttons

Use the [footer styles](../demo/src/screens/frame-actions.css) to make the result of each click predictable.

| Variant | Label | Behavior |
| --- | --- | --- |
| Primary | Review | Open the draft |
| Primary | Send an email | Confirm the reviewed action |
| Primary | Save result | Run a private action that can be undone, without a review |
| Outline | Send to agent | Hand off the request with the suggested action |
| Ghost | Dismiss | Close the draft |

Name the confirmation after the specific operation.
Keep the reason for a disabled action visible beside the relevant field or choice.

### Right-aligned card actions

Place Dismiss on the left and group the agent action and primary action on the right.
Put Review or the confirmation last, at the far right, and keep the keyboard order consistent with the layout.
An approval card without Dismiss places Ask agent directly before Confirm.
When three buttons appear in a frame 460px wide or narrower, give the primary action the full bottom row.

## Accessibility

- Pair every tool icon with a visible action label.
- Announce a suggestion or choice through the composer status region without moving focus out of the text field.
- Keep a visible keyboard focus indicator in both color schemes.
- Provide a keyboard path for changing dates, times and board positions.
- Check that missing fields and errors are readable without relying on color.

Run `npm run demo` and use Examples in the existing composer to try the nine tools.
Follow the [verification guide](verification.md) for browser, accessibility and visual checks.
