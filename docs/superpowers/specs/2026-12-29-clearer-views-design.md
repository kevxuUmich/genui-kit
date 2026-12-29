# Clearer views: open with a picture, and draw it to one set of rules

Builds on `2026-12-23-richer-views-design.md`.

## Why

A generated view is clean and easy for the model to write, but it is mostly lists and text.
"How do you make cake" buries the amounts inside the steps.
"How does a semantic cache work" is a numbered list, which cannot show a branch.
A timeline is a plain list with dates.
The person should get something informative, good-looking and just what they need, from the same small model.

## What the person sees

Mockups drawn from real Claude Haiku 5.5 answers: https://claude.ai/artifact/TUDTRhu4VPc9HGVD6EBTea

**Making something:** what you need, what to do, and where the time goes.

```
A simple sponge needs eggs, sugar, flour and butter.
From the model, not looked up

Ingredients            Method
4 large   Eggs         1  Preheat and prepare     10 min
200 g     Sugar        2  Whisk eggs and sugar     8 min
200 g     Flour        3  Fold in flour            3 min
100 g     Butter       4  Bake                    30 min
----------------------------------------------------------
51 min in all
[ Preheat 10 ][ Whisk 8 ][3][######## Bake 30 ########]
```

**How something works:** a flow, with the answer written on each arrow.

```
              [ Similar enough? ]
          Yes |                 | No
  [ Return cached answer ]  [ Call the model ]
                                 |
                            [ Store new pair ]
```

**How something came about:** a line with the time between events.

```
o---- 15 years ----o---- 4 years ----o---- 6 years ----o
1997               2012              2016              2022
Deep Blue wins     ImageNet          AlphaGo wins      ChatGPT
```

**A broad subject, such as "create a visualization for ai":** one chart that shows how it changed, then the timeline.

**A trip:** one column for each day.

## Goals

- The first thing in a view answers the question by itself.
- Every chart, flow and timeline follows the same rules for spacing, axes, type and color.
- The rules are written down where the model, a designer and the next agent each read them, and a check fails when the code breaks one.
- It stays on Haiku, at about $0.0006 a view, with the first line of parts on screen within the 3 seconds that `try-views.ts` allows at the median.

## Non-goals

- Photos in this first pull request.
  They follow in their own, described under "Photos come second".
- Looked-up figures, maps, generated images and HTML written by the model.

## Anti-goals

- A better-looking way to be wrong.
- Decoration.
  A picture that is attractive but beside the point slightly lowers understanding.
- A layout the model has to get right.

## What the tests on real models showed

All runs used the live API on 2026-12-29, with small samples.

| Question | Result | Decision |
| --- | --- | --- |
| Does a better model fix it? | On today's rules, Opus 5.6 opened with a visual in 4 of 12 views and Haiku in 6 of 18, at about 57 times the cost | Stay on Haiku and change the rules and parts |
| What does Opus draw with no parts list? | Branching flows, a labeled growth curve, ingredient tiles and a time strip, in 16 to 30 seconds | Add those forms as parts |
| Does Haiku use an ingredient list and times? | 6 of 6 cake views had amounts and a time for every step | Kept |
| Does a broad subject open with a chart? | "Draw that first" gave a timeline first in 3 of 3 runs once photos were out of the rules. "The first part is always line or bars" gave a chart first in 18 of 18 | The stricter wording |
| Flow as boxes that each list where they lead | 8 of 19 flows pointed at a box that did not exist | Rejected |
| Flow as boxes in order, where a question names its side exit | All could be drawn, but 3 of 3 cache flows had yes and no the wrong way round, and the water cycle never closed | Rejected |
| Flow as boxes in order, where a question names both answers | 6 of 6 cache flows were right, but code had to guess where a branch ends | Rejected |
| Flow as a list of arrows: from, answer, to | 24 of 24 had no arrow from nowhere, 3 of 3 cache flows were right, and 6 of 6 cycles closed | Chosen |

Two weaknesses remain in the chosen form.
All 3 HTTPS flows used the parties, browser and server, as boxes, which tangled the arrows.
16 of the 24 flows came with a steps part, which mostly repeats the flow.
The rules below address both, and the live check has to confirm it.

## Approaches

1. **New parts and rules, drawn by our code (picked).**
   It costs the same as today and cannot produce a broken layout.
   The kit draws only the forms it has parts for.
2. **The same, on Opus 5.6.**
   The content is fuller, at about 50 times the cost and nearly three times the wait.
3. **Opus writes the whole card.**
   It gets closest to the reference recordings, but takes 16 to 30 seconds at about $0.06 a view, and layouts can break.

## Rules for the model

These go into `VIEW_PROMPT`.

- Use 2 to 4 parts, or one flow by itself.
  The first is a picture of the answer, not words about it.
  A plan may use up to 6, and groups its days when there are more.
- Choose by what the person wants to do:

| The person wants to | The view opens with |
| --- | --- |
| Make something | Amounts, then steps |
| Understand how something works | A flow |
| See change over time | A line |
| See which is bigger | Bars |
| Choose between two or three things | A comparison |
| Learn how something came about | A timeline |
| Plan a trip or a schedule | One steps part for each day |
| See what a whole is made of | Shares |
| Visualize a broad subject | A line or bars of the one measure that best shows it, never a timeline |

- **Flow:** 4 to 10 arrows.
  A box is a step or a state, never a person, a device or a place that only takes part.
  A check is a box with one arrow for each answer.
  A cycle ends with an arrow back to an earlier box.
  Nothing after a flow tells its stages again.
  Steps beside a flow cover something else to do, such as setting it up.
- **Amounts:** the quantity with its unit, then the thing.
  Steps never repeat the amounts.
- **Steps:** a time for every step, or for none.
- **Bars and lines:** when the largest is over 50 times the smallest, choose another measure or a table.
- **Stats:** the figure and a short unit, with no "about", because the card already says nothing was looked up.
- At most one text part, under 40 words.
- **The main point** never states a multiple or a percent of change, because the model works it out badly.
  One AI view said "roughly tenfold" over a chart that rose from 7 to 96.

## Rules for drawing

These go into a new "Generated views" section of `docs/design-system.md`.
The View page of the site's design system shows the new parts.

**Space and shape**

- One spacing scale: 4, 8, 12, 16, 24 and 32.
- The card's side padding is 24, and 16 on a phone.
  Every title, axis, divider and chart lines up with it.
- Three gaps, always in this order: 4 inside a label, 16 from a title to its chart, 24 on each side of a divider.
- One radius for each size: 4 for bars, 8 for boxes, 12 for a grouped surface, 16 for the card.
- Dividers are 1px and stop at the padding.
  They separate parts and never box them in.

**Type**

- 20 for the main point, 14 for a part's title, 13 for body and values, 12 for axes and captions.
  On a phone the main point is 16, as today.
- One headline figure in a stat is 22, with its unit at 13 beside it.
- Numbers use figures of equal width wherever they line up.

**Charts**

- Axis numbers sit just above their gridline, at its left end.
- Gridlines are faint, at most five, and run to the padding.
  The baseline is darker.
- The gap under the baseline is twice the gap over a gridline.
- As many x labels as fit, evenly spaced, and always the first and the last.
- One line has its first and last values written on it, and needs no legend.
- Two or more lines each get a chip that shows the value, and choosing a chip dims the others.
- The value follows a pointer, a finger or the arrow keys, as today.
  Nothing is readable only on hover.

**Flow**

- Boxes sit in rows, up to three across, and each box is below every box that leads to it.
- An arrow only joins neighboring rows, and its answer is written on it.
  Any other link is written inside the box, such as "Back to Read temperature".
- On a phone a row holds two boxes, and a flow with a row of three becomes one column where each box says where its answers lead.

**Timeline**

- Events sit on a line with the time between them written in the gap, when both dates are plain years.
- With more than five events, or on a phone, the line runs down the side.

**Color**

- One blue, with one job in each part: the bar the headline names, the line of a chart, the points of a timeline, the question in a flow, or the longest step.
- Several lines keep today's series colors.
- Text is never colored, and no meaning rests on color alone.

## How it works

- **Schema:** amounts joins the entry that stats, timeline and steps share, and flow joins the one that table and compare share.
  The schema gains no new shape, and the live API accepted it on Haiku.
- **Types:** `Part` gains `AmountsPart` and `FlowPart`, and each step gains `time`, which can be empty.
  A view saved before this change still reads.
- **A flow that cannot be drawn becomes a table**, as a comparison of four things does today.
  That covers arrows that never join the others and more than three boxes across.
  A second start that leads into the flow is drawn, because a real water cycle has both the sea and plants.
  A box that leads to itself says that it repeats.
- **Layout:** `arrange` pairs amounts with the steps after them, and puts up to three steps parts in a row on one line.
  While the view builds, a run of days waits until it ends or reaches three, so nothing moves once drawn.
- **Arithmetic is code's job:** the total time, the width of each block and the years between events.
  The strip appears under amounts and steps, and only when code can read every time, so "overnight" gives a list with no total.
- **Drawing** stays in the demo's `views` folder, one file for each part.
  `views.css` is already 516 lines, so it splits the same way.
- **Opus 5.6 as the view model:** today `claudeGenerator({ model: "claude-opus-5-6" })` fails with a 400, because the kit always turns thinking off and that model does not allow it.
  The kit will turn thinking off only for Haiku models and leave it out for any other.
  `claudeWriter` sends the same setting, so it gets the same fix.
  Its limits of 256 tokens and 3 seconds may be too tight for a model that thinks, so a live call decides them.

## What holds the rules

| Rule | Held by |
| --- | --- |
| Which part opens a view, no arrow from nowhere, both answers on a question, amounts and times for a recipe, no multiple in the main point | `demo/scripts/try-views.ts`, on the live model |
| Spacing, radius and type sizes | A test that fails on a value off the scale in the view styles |
| Label positions, gaps, no crossing arrows, nothing moving while it builds | Browser tests that measure the page |
| How it all looks, in light and dark, on a desktop and a phone | Screenshots |
| A model that does not allow thinking to be off | A test on the request the kit sends |

## Photos come second

A photo of the finished cake is worth having, and it needs a decision that this part does not.

- The model names the subject, and code finds the photo.
  The model never writes a link.
- A second Haiku call looks at the photo, for about $0.0001.
  When it is not clearly the subject, the view shows no photo.
- Each photo carries its author and license.
- It cannot be right every time.
  The top search result was unusable for 3 of 10 subjects.
  The check rejected those 3, but it also passed some weak ones.
- Haiku left the photo out of all 3 cake views, so the rule for asking needs its own test.
- **Needed from Kevin at that point:** which photo service to use, and a key for it.
  Without a key, Openverse stopped after 10 searches.

## Risks

- **A clear flow can still be wrong.**
  Code can check that arrows connect, not that they are true.
- **Figures still vary.**
  Haiku put AI investment in 2017 at 16 billion dollars in one run and 40 billion in another.
- **A trip shows its first line later,** because its days wait for each other.
  The live check measures it.
- **Upgrading needs work from apps.**
  An app that maps every kind to a component gets a type error until it draws the two new ones, so this is a 0.3.0.
- **The samples are small,** mostly 3 runs for each question.

## My calls, not discussed

- The line under the headline changes from "Estimates from the model, not looked up" to "From the model, not looked up", on every view.
  A flow holds no estimates, but it was not looked up either.
- The tinted tile behind stats goes, and space and one divider do its job.
- Choosing a legend chip is the only new interaction.
  The first two recordings do more, and one was "a little overboard".
- The infectious diseases example stays as the recorded view, made again with the new rules.
- The total under a recipe adds up the steps, so it can overstate the time when two run at once.

## How we will know it works

- `try-views.ts` passes on the live model with the new checks and new requests: a cake, a semantic cache, HTTPS, the water cycle, AI and a trip.
- Both prompts that started this, "how do you make cake" and "create a visualization for ai", are typed into the running demo and looked at in light and dark, at 320px and 1440px.
- A view builds on Opus 5.6 with the shipped code.
- Lint, types, unit tests, `npm run eval`, browser tests, accessibility checks, screenshots and size limits pass.
