# Draft the next useful interaction

Use this instruction when designing an action or prompting an agent that prepares its card.

> Read the current message as a work in progress.
> Identify the most likely task and the next decision the person will need to make.
> Show the control that helps them make that decision as soon as the task is clear.
> Prepare one editable draft using their edits first, their explicit words second, and the available context third.
> [Float the draft](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#composer) over the feed or conversation and keep the actions visible as its contents scroll.
> Use a [layered shadow](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#corners-and-depth) that is strongest at the card edge and fades quickly.
> Group related fields with spacing and use [inset dividers](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#inset-dividers) aligned with the content margins when a line helps separate them.
> Use [14px text](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#typography-and-spacing) for the message and the values people need to read or edit.
> Keep labels, metadata and shortcuts smaller.
> [Right-align card actions](https://github.com/kevxuUmich/genui-kit/blob/main/docs/design-system.md#right-aligned-card-actions) with the primary action last and Dismiss on the left.
> On narrow cards, place the primary action below the other two buttons.
> Infer a concise title or summary from the topic, activity, and people they named.
> When several values are plausible, choose the best supported option the app supplied and mark it as suggested.
> If no safe option fits, leave that part open and surface the missing decision.
> Never invent identities, permissions, amounts, or commitments.
> As the message changes, revise only the parts the person has not edited.
> Wait for confirmation before an action that spends money, reaches someone else or cannot be undone.

## Example progression

| As the person types | What the card should show |
| --- | --- |
| “Schedule a meeting” | A draft titled “Meeting,” a suggested future slot, and its week with busy times visible |
| “Schedule a meeting with Sam” | “Meeting with Sam” and a time that works with Sam’s known availability |
| “Schedule a meeting about hiring tomorrow at 3” | “Hiring” at 3 PM tomorrow, with any conflict visible |
| “Draft an email about the hiring plan” | A suggested subject and a draft grounded in the request, with the recipient open |
| “Send money to Alex” | A recipient to verify and an empty amount field |

## How to add an action

1. Define the action and its fields in the config.
Use the decision model to recognize intent even when required details are missing.
2. Use `parse` for explicit structured values and `draft(text, { now, timeZone, locale })` for a fast local proposal.
Keep the draft pure and use only data safe to ship to the browser.
Return `fields` for the first preview and optionally a `choice` with a parsed field name and a map from labels to complete field patches.
3. Give the writer enough context to choose.
The writer receives the labels, clock and time zone in `input.choice` and returns the selected label under the named field alongside its text fields.
The server applies only an offered patch and keeps parsed values and resolved identities separate.
Keep related fields together so moving a meeting also moves its end.
4. Show the relevant view immediately.
For a meeting, use the person's local time and check the coming two weeks for free weekday slots unless they specify a date.
Show the proposed time alongside the calendar so a person can change it without rewriting the prompt.
5. Say what the action spends and who it reaches with `effects`, and whether it can be put back with `undo`.
An action without `effects` always waits for the person.
6. Test incomplete requests, refinements, manual overrides, unavailable options and the no-model path.
Verify that a late answer cannot change a newer draft or run the action.

The [event draft](../demo/src/parse/event.ts) builds the calendar choices.
The [writer instructions](../src/server/claude.ts) guide the model and the [fill route](../src/server/ops/fill.ts) applies its selection.
