# Drafting a card from an incomplete request

“Schedule a meeting” is enough to open a calendar.
The user can pick a time while they decide who to invite.
Use the following instructions for an agent that prepares a draft.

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
> If none of the options fit, leave the field blank and ask the user to choose.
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
   Test whether the matcher recognizes the task before the user supplies all required values.
2. Use `parse` for explicit values and `draft(text, { now, timeZone, locale })` for local suggestions.
   Keep `draft` pure and limit its inputs to data safe for the browser.
   Return `fields` for the initial preview.
3. To offer alternatives, return a `choice` with a parsed field name and a map of labels to complete field patches.
   The writer receives the labels, clock and time zone in `input.choice` and returns a label under the named field alongside its text fields.
   The server applies only an offered patch and keeps parsed values separate from resolved identities.
4. For a meeting, include both start and end times in each patch so they change together.
   Unless the user gives a date, look for free weekday slots over the next two weeks.
   Show the suggested slot in local time on an editable calendar.
5. Declare costs and recipients in `effects` and provide `undo` for reversible actions.
   An action without `effects` always waits for confirmation.
6. Test partial requests, refinements, manual edits, unavailable slots and offline behavior.
   Verify that late replies can't overwrite a newer draft or run the action.

The [event draft](../demo/src/parse/event.ts) builds the calendar choices.
The [writer instructions](../src/server/claude.ts) guide the model and the [fill route](../src/server/ops/fill.ts) applies its selection.
