# Richer views: a main point, a layout and two new parts

Builds on `2026-12-23-generated-views-design.md` and ships in the same pull request.

## Why

A generated view answers the request, but it looks plain.
Every part is full width, stacked and equally important, and every bar is the same blue.
Nothing tells the reader what matters.

## What the person sees

Mockups, drawn from real Claude Haiku 5.5 answers: https://claude.ai/artifact/NLCMX8nC7vjpAWWyy9ZLFp

```
create an visualization for infectious diseases
Respiratory infections cause the most infectious deaths,
ahead of diarrheal disease and tuberculosis.
Estimates from the model, not looked up
--------------------------------------+------------------
Lower respiratory infections     2.5  |
####################################  |  All infectious
Diarrheal diseases               1.5  |  disease deaths
=====================                 |  About 10 million
Tuberculosis                     1.3  |
==================                    |
--------------------------------------+------------------
Disease        Causative agent        Main transmission
```

- **Headline:** one sentence at the top says the main point.
- **Highlight:** the row the headline is about is blue, and the other rows are gray.
- **Side by side:** two small parts in a row share a line, with stats in a tinted tile.
  On a phone they stack.
- **Shares:** a new part for amounts that make up one whole, with the remainder shown as "Other".
- **Comparison matrix:** a new part for two or three things set against each other, one column each and one fact per row.

```
                        | Cat               | Dog
------------------------+-------------------+-------------------
Typical lifespan        | 12 to 18 years    | 10 to 13 years
Daily walks needed      | x No              | v Yes
Can be left alone       | v Yes             | x No
Typical yearly cost     | 800 to 1,200 USD  | 1,000 to 1,500 USD
```

- **While it builds:** the headline's space holds "Drawing the next part", then the headline replaces it, so nothing below moves.

## Goals

- A reader who looks for two seconds learns the main point.
- The headline, the highlight and the chart never disagree.
- Nothing moves after it is drawn.
- The first line of parts is on screen in about 2 seconds at the median, on the same model and the same budget.

## Non-goals

- Maps, diagrams, images and looked-up figures.
  Each needs its own design.
- Growing charts, shared colors across parts, sorting and filtering.
  They come after this.

## Anti-goals

- A bigger, bolder way to be wrong.
  Emphasis makes a bad figure louder.
- Layout the model has to get right.

## What the tests on real models changed

All runs used the live API on 2026-12-23, with small samples.

| Idea | Result | Decision |
| --- | --- | --- |
| Add the new parts to today's schema | Haiku refuses it as too large. Any one addition fits, but most combinations do not | Parts with the same shape share one schema entry |
| The model marks parts as half width | 7 of 11 marked parts had no partner | A fixed rule pairs small neighbors |
| The model writes the headline first | 1 of 9 disease views highlighted the wrong row, and headlines were vague | The headline and highlight are written after the data |
| The headline is written last | 18 of 18 disease views matched their chart | Kept |
| Tell the model that stats must not repeat the chart | 21 of 35 stats still did | Code drops repeats |
| Ask for comparison cells of at most 5 words, and Yes or No where that is the answer | Cells over 5 words fell from 13 of 20 to 12 of 217. All 14 matrices had the right number of cells in every row, and 36 cells were Yes or No | Added to the prompt |
| Ask for one figure beside a chart, instead of up to three | 13 of 14 disease views paired the chart with a figure, up from 13 of 20 | Added to the prompt |
| Ask for a timeline as a follow-up | 4 of 4 turned the chart's diseases into events, dated "2.5 million" | The prompt asks for content that suits the new kind, and the live check fails on an amount used as a date |
| Sonnet 5.6 instead of Haiku 5.5 | Twice as slow, about 26 times the cost, and no clearly better layouts | Stay on Haiku |

## Approaches

1. **The model writes the content and code does the layout (recommended).** It works on Haiku, and the layout cannot come out broken.
   Layouts vary only as much as the rule allows.
2. **The model also chooses the layout.** This allows more variety, but Haiku leaves gaps, and nesting parts in rows makes the schema too large for it.
3. **Move to Sonnet 5.6 and let it choose.** It accepts the larger schema.
   At about $0.015 a view, the $0.50 daily budget covers about 33 views instead of 300.

## How it works

- **Schema:** stats, timeline and steps share one shape, bars and shares share another, and table and comparison share a third.
  The server turns them back into today's typed parts, so an app still gets one type for each kind.
- **Headline:** a view gains `lead`, sent after the last part.
  The limit is 120 characters, and the model is asked for 100.
  With no lead, or one that is too long, the view's title takes its place.
- **Highlight:** `bars` gains `highlight`, which must match a row's label or it is ignored.
  Once the headline arrives, a highlight it does not name is cleared.
  With no highlight, every bar is blue, as today.
- **Layout:** one function in the core, `arrange`, decides the lines in the browser, so the server streams parts as before.
- **Pairing:** stats, steps, text, shares and bars with up to 6 rows count as small.
  Two in a row share a line.
- **Matrix:** always full width, with the names in a tinted row across the top and a rule between columns.
  A cell that is Yes or No, alone or before a comma or a bracket, gets a check or a cross beside the word.
  The marks are black and gray, never green and red, because yes is not always the better answer.
  The heading over the facts, such as "Factor", is read by screen readers and not shown.
  On a phone each fact moves above its row of values, so the things stay side by side.
  A comparison of one thing, or of more than three, is drawn as a table.
- **Order of arrival:** a small part waits for the next part to finish, so a line is drawn once and complete.
- **Repeats:** a stat is dropped when a chart in the view already shows that name with that figure, or with one within 10% of it, or a matrix cell already holds it.
  A part with nothing left is dropped, and so is a chart with the same rows as an earlier one.
  The prompt also stops a chart's period from repeating its unit, as in "USD per year, Per year", and a period can be empty.
- **Order:** bars are drawn largest first, unless the labels are in an order of their own, such as ages or years.
  A timeline is drawn by year when every event has one.
- **Shares:** at most four slices.
  A part whose slices add up to more than 101%, which leaves room for rounding, is drawn as bars, because they do not claim to make up a whole.
- **If building stops partway:** the headline's space says so, and the finished parts stay.

## Risks

- **Figures still vary.** Four of nine disease views gave a total number of deaths, and it came back as 9, 10, 14 and 15 million.
  Stats therefore stay at today's size, and the estimates line sits right under the headline.
  Looked-up figures are the real fix, and I would design them next.
- **The headline can be confidently wrong.** Matching the chart is not the same as being true.
- **The first line arrives a little later.** Over 24 requests, waiting for a partner moved the median from 1.4 to 2.0 seconds, and the worst case was 2.8.
- **Haiku's schema limit is close.** A later part that needs a new shape may not fit, so `demo/scripts/try-views.ts` checks that the live API still accepts the schema.

## My calls, not discussed

- On Agent Home the request becomes a small line above the headline.
  In Chat Assistant it stays in the message bubble.
- The model's own title is shown only when there is no headline.
- A comparison opens with its matrix, because that is what the person asked for.
- The matrix does not mark a winner in each row.
  The model would have to judge what is better, and often neither is.
- The key takeaway I first listed as a separate part is now the headline, because a view needs only one.

## How we will know it works

- 20 disease views and 20 varied requests on the real model: no highlight on a row the headline is not about, no repeated figure, and no gap in the layout.
- The first line of parts appears within 2 seconds at the median, measured again.
- Twelve messages that should get no view still get none.
- Browser tests check that nothing moves while a view builds, on a phone and a desktop.
- Screenshots and accessibility checks cover the new parts in light and dark, including a matrix of three things on a phone.
- A follow-up such as "make it a timeline" still works, and the recorded view for the hosted demo is made again.
