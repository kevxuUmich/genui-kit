# Generated views: build the UI someone asks for

## Why

The point of genui-kit is to generate UI on the spot.
Today it picks one of nine prebuilt cards and fills in the fields.
"create an visualization for infectious diseases" has no card, so nothing gets made.

## What the person sees

They type a request that no card fits and press Enter.
Their message stays on screen, and a view builds with it, one part at a time.

```
create an visualization for infectious diseases

  Infectious diseases at a glance
  Estimates from the model, not looked up

  How far one case spreads (people infected, no immunity)
  Measles     ################  12-18                [Show as table]
  Chickenpox  ##########        10-12
  Flu         #                 1-2

  How each one spreads
  Disease     Route             Vaccine
  Measles     Airborne          Yes
  Malaria     Mosquito bites    Yes, for children

  Drawing the next part...
```

- **Agent Home:** the view is a card at the top of the feed, titled with what they asked for. "Continue in chat" opens it in Chat Assistant, with the request and the view already in the thread.
- **Chat Assistant:** the request and the view go straight into the thread.
- **The prompt never disappears.** Today, pressing Enter with no card on Agent Home clears the composer and only adds a line to "Done today", below the feed. Now the request shows at the top of the feed at once, and stays there when no view is built.
- "make it a timeline" or "add cholera" builds a new view from the last one.
- Every chart has a table version one click away.
- "thanks" or "how does this work?" gets no view, and the message is sent as it is today.
- If building stops partway, the finished parts stay, with a Try again button.

## Goals

- A new layout for each request, chosen by the model, with no config entry for the topic.
- The first part on screen soon enough to feel immediate. The target is 2 seconds, to be measured.
- The app's own components draw every part, so a view matches the rest of the app.

## Non-goals

- The model writing HTML, CSS, SVG or code.
- Views that act. Sending, paying and booking stay with cards and their confirm step.
- Nested layouts. The Claude API does not support recursive schemas, so a view is a flat list.

## Anti-goals

- A tenth fixed card that happens to be called "visualization".
- Numbers that look sourced when they are not.
- Parts that move or redraw after they appear.

## Approaches

1. **The model arranges parts, the app draws them (picked).** The result is plain JSON, on-brand and safe to show. It can only make what the parts allow.
2. **The model writes raw HTML in a sandboxed frame.** It can make almost anything, but it is slower, looks different every time and is hard to edit.

## How it works

| Layer | Adds |
| --- | --- |
| `src/core` | The part types, their limits, and the check every part must pass |
| `src/server` | A `generate` op and binding, and `claudeGenerator()` in `claude.ts` |
| `src/react` | `useGenerated`, which streams a view and holds its state, with no styling |
| `demo` | One component per part, drawn with the existing tokens |

- **Parts in the first version:** text, stats, bars, line, table, timeline and steps.
- **When it runs:** only after Enter, and only when no card was showing. Typing never starts it.
- **Declining:** the model can return no parts, which leaves an ordinary message.
- **Checking:** the server checks each part as it closes and drops a bad one. The API does not enforce lengths or counts, so our code does.
- **Limits:** 6 parts, 12 rows, 6 columns and 50 points. Text only, with no links or images.
- **Missing component:** the demo maps every part kind to a component by type, so a kind with no component fails typecheck.
- **The composer's state machine does not change.** The app starts a view from `onSend`.

## Where the numbers come from

- The first version has no data source, so every view says "Estimates from the model, not looked up".
- Code adds that line, never the model.
- Every chart and stat must name its unit and the period it covers.
- When the model is unsure of a figure, it is told to use a part that needs none, such as a table of how each disease spreads.
- Live web lookups can come later. Web search results arrive as JSON without citations, so linking each number to its source needs its own design.

## My calls, not discussed

- **Model:** start with Claude Haiku 5.5, the writer's default. Move to Sonnet 5.6 if Haiku's layouts are weak on the test prompts.
- **Spinning off:** "Continue in chat" is in the first version. A document is not, because the demo has no document screen to open it in.
- **Cost:** about $0.00065 a view at 1,500 tokens in and 1,000 out, an estimate to be measured. A cap of 300 a day adds about $0.20, which keeps the demo under its $0.50 budget.
- **Hosted demo:** it has no live route, so it replays a recorded view for this one example. For anything else it says that building a view needs the live version. Turning on the live route is a separate decision, because it spends money.
- **Branch:** its own branch and worktree, because the Amazon card is still being changed in this one.

## What else changes

- `docs/design.md`: the non-goal "An LLM writing UI" becomes "An LLM writing markup or code". The line saying the UI is "not written by an LLM" is corrected.
- The README and the site describe views beside cards.
- The daily cap table gains a column for views, with a migration for the existing one.
- The size budgets for the core, server and React bundles are measured again.

## How we will know it works

- The infectious diseases request builds a view with at least two kinds of part, in the browser, with the real model.
- On both screens, pressing Enter with no card always leaves the request visible.
- "Continue in chat" shows the same request and view in Chat Assistant, and a follow-up there builds from it.
- Twelve varied requests build views, and twelve that should not (small talk, questions, "don't buy socks") build none.
- Tests cover a bad part, a view cut off partway, a refusal, the cap, and leaving mid-build.
- Each part passes the accessibility checks, on a phone and a desktop, in light and dark.

## Left out

Buttons and inputs inside a view, hand-editing values, parts defined by each app, saving or sharing views, maps, and opening a view as a document.
