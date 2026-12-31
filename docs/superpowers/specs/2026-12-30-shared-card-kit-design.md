# A shared card kit

Status: both steps are built, as `useDrawnCard`, `DrawnCard` and the `pick`, `style` and `draw` bindings.
It replaces the whole-card drawing in `2026-12-30-generated-cards-design.md`, which is removed.
The live demo passes none of these bindings, so it does not use this yet.

## Why

A tool with no card gets one drawn from scratch by a model.
That takes about 5 seconds, because the model writes every box and button again for each tool.
A shared kit holds those parts once.
One model picks the parts, another decides how they look, and nobody builds anything for a single app.

## What the person sees

An agent asks to book a ride.
The plain rows show at once.
In under 2 seconds they become a card in Uber's black and white, with the ride types to pick from and the price at the bottom.
The next ride request opens as that card straight away.
A part the kit does not have, such as colored code changes, shows as a plain list first and is swapped for a drawn one when it is ready.

## Goals

- A new card is ready in under 2 seconds at the median, with requests made one at a time.
- Every card passes on the first try, because the parts are already tested.
- The app chooses its own models for each step, and the kit works with none.
- An app can fix its own colors, or swap any part for its own component.

## Not goals

- An exact copy of another product.
- Parts or layouts written for one app.
- Editing a list. Lists stay read-only.

## Approaches

| Approach | Wait | What it gives up |
| --- | --- | --- |
| Draw every card from scratch (the first version) | 5.3 s | Slow, and 3 of 25 needed a redo or failed |
| Kit only | 1.6 s | Anything the kit lacks looks plain |
| **Kit, then drawn pieces (picked)** | 1.6 s, special pieces later | Two steps to build |

## Step 1: the main parts

### Parts

| Field | Parts to pick from |
| --- | --- |
| Text the person can change | large title, one line, long note |
| Number, date, time | one box each |
| Choice | tiles with details, list, short buttons |
| Fact | title, quiet line, total, labelled row, paragraph |
| Picture | wide photo, small cover |
| List of names | rounded labels, lines |
| List of items | rows, table |

Tabs hold background facts only.
An argument, a price or a list of names is never inside one.

### How a card is made

1. The browser sends the tool's names, labels and shapes. It never sends a value.
2. The server asks the decision model one question per field, all in one call: which part fits?
3. The server gives those picks to the look model, which answers with a short list of settings: colors, corner size, spacing, title size, label position, how a chosen option is marked, the order of the fields and any tabs.
4. Code checks the settings and builds the card from the kit.
5. The browser saves the picks and settings for the next request.

### What code guarantees

- Every field is on the card once. A field the model forgot is added before the total, and one it made up is dropped.
- Text always has enough contrast. Code moves a color until it does.
- Sizes stay inside set limits, and anything unreadable falls back to a neutral setting.
- Tab names use only the tool's own words.
- Labels come from the tool, and only titles and pictures go without one.
- If a model fails or is missing, the card still shows, with the usual part for each field and a neutral look.

A bad answer is repaired, never sent back, so there are no redos.

### Models

Each step is a function the app passes in, so any model works.

| Function | Job | Ours to start with |
| --- | --- | --- |
| `pick` | One answer per field from a list | The Gemini and TypeSafe decision models |
| `style` | The settings for the look | Claude, Haiku unless the app names another |
| `draw` | One missing piece | Claude, Haiku unless the app names another |

### The app's own look

An app can set any color, font or size itself, and the model fills in the rest.
A tool from a company the model does not know got different colors on each try, so this matters most there.

### Where it lives

- The kit is React parts in `src/react`, on the page itself. Our code writes them, so they need no frame.
- The settings become CSS variables on the card.
- The parts' styles ship as one optional stylesheet. **This changes a house rule**: `AGENTS.md` and a lint rule both say the package ships unstyled parts. The stylesheet is separate, so an app that does not import it gets unstyled parts as before.

## Step 2: drawn pieces

1. The decision model can answer that a background list needs its own drawing. It is never offered for anything the tool will send, the total or a list of names, or when the app passes no `draw`.
2. The card shows at once with the plain list.
3. The browser asks for the piece. It sends names, labels, the possible states and the card's colors, never a value.
4. Code writes a plain fragment that already has a mark for every value, and the model only arranges and styles it.
5. The browser opens the piece in a frame that runs no scripts and loads nothing, writes the values in as text and fixes faint text.
6. It checks the piece at two widths. If it passes, it replaces the list and is saved. If it fails, the list stays, and the next card asks again.

### What the check covers

- Every value is there once, can be seen, and is not cut off, covered, wider than the box around it or run into the next value.
- The piece adds no words or numbers of its own, in its HTML or its CSS.
- Each state looks different from the others.
- The piece fits a card 300 pixels wide and one 640 pixels wide.

Every value goes through each of these, except that covering is tried on up to 40 of each kind, spread over the list, because it is slow.
A list of more than 1,000 items stays plain, because checking it would freeze the page for more than half a second.

### What code does so that more pieces pass

- A state's own colors win over any other rule in the piece.
- A short value stays on one line, and its box is never narrower than its text.
- A bare number can get its name in front, such as Row 14, when the model asks for it.

### What a piece cannot do

A piece shows text and states.
A value cannot set a size, such as the height of a bar, so charts and calendars stay a list or a table.

## What the tests showed

Five tools, with made-up requests:

- The decision model took 0.2 seconds and picked the same parts in 15 of 15 repeats.
- The two models together took 1.6 seconds at the median and 2.2 at worst.
- 30 of 30 kit cards passed the browser check on the first try, in Chromium only.
- Once step 1 was built, `demo/scripts/try-cards.ts` made 25 real cards in each of two runs. All 50 passed in Chromium and WebKit, at a median of 1.5 seconds and 2.2 at worst.

Two special pieces, a code change and a seat map, also in Chromium only:

| Model | Passed on the first try | Wait | Cost per piece |
| --- | --- | --- | --- |
| Haiku 5.5, first instructions | 1 of 8 | 3.2 s | $0.0006 |
| Haiku 5.5, clearer instructions and the color fix | 12 of 12 | 2.8 s | $0.0004 |
| Sonnet 5.6, clearer instructions | 8 of 8 | 5.2 s | $0.009 |
| Opus 5.6, clearer instructions | 6 of 6 | 8.0 s | $0.024 |

Once step 2 was built, `demo/scripts/try-cards.ts` made real pieces for four made-up requests: a code change, a seat map, a train line and a chat.
Each was checked in Chromium and WebKit, at both widths, with two sets of values.

| Model | Passed on the first try | Wait |
| --- | --- | --- |
| Haiku 5.5 | 20 of 20 | 2.3 s |
| Sonnet 5.6 | 8 of 8 | 4.0 s |

The same run made 40 cards. The decision model asked for a drawing for those four lists every time, and never for the price list, the songs or the other tools.

Haiku's pieces pass but look less like the product: two of its five chats put the person's own messages on the left.
Sonnet is the better choice for pieces in a real app, and Haiku keeps a demo cheap.

## Done when

- Every part is tested in light and dark, at 300 and 640 pixels, in Chromium and WebKit, with the keyboard and the accessibility rules.
- A script makes five cards for each tool: all pass, with a median under 2 seconds.
- The same script makes 20 pieces with Haiku: at least 18 pass, with a median under 3.5 seconds.
- No value is ever in a request to a model.
- With no models at all, every tool still gets a working card.
- The docs, size limits and the old design note are updated in the same change.

## Left to the builder

- The names of the settings and their limits.
- The exact questions for the decision model.
- How the saved entry is versioned, so an old one is dropped when the kit changes.
