# Drawn cards: a card for a tool nobody has designed one for

Status: replaced by `2026-12-30-shared-card-kit-design.md`.
`useDrawnCard` and `DrawnCard` now build the card from shared parts.
The `draw` binding, the frame and the check described here stay for the single drawn pieces of that design's step 2, and no exported hook uses them yet.

## Why

A tool with no action in the config has no card.
`FieldPreview` shows its arguments as plain rows, but the person cannot edit them, and every request looks the same.
An earlier version picked parts from a set the app built for each product.
That moved the work from drawing cards to building parts, so it was dropped.

## What the person sees

An agent asks to call `book_room`.
The plain rows appear at once.
A few seconds later they become a card that looks like the room-booking product, with the rooms to pick from, the day, the hours and the price.
The person picks another room and presses Approve, which is the app's own button.
The next request for that tool opens as a card at once, with its own values.

## How it works

1. The app passes the tool's definition, the call's arguments, and any facts it looked up.
2. `drawnSpec` keeps the names, labels, kinds and shapes, and drops every value.
3. The model answers with one HTML fragment and marks where each value goes, such as `data-show="cost"`.
4. The browser opens the fragment off screen at 300 and 640 pixels, fills it with the real values and checks it.
5. Problems go back to the model with the drawing, for three tries in all.
6. A drawing that passes is saved in the browser, and is checked again for every later request.
7. If none passes, the rows stay.

## What the check covers

- Every argument and fact is on the card once or more, and nothing else is.
- Every argument, price and list of names is outside the tabs.
- Every value can be read: not hidden, cut off, covered, tiny or faint, at both widths.
- The chosen option looks different from the others.
- The model wrote no number, and no word that is not the tool's own or a plain heading.
- Every control does something.

The frame's own policy blocks scripts, and every outside request except the pictures the app passed.

## What it does not cover

- A tool whose own description misleads. The words come from the tool, so the app must trust it.
- Taste. A card can pass and still look plain, or differ from the product.
- Editing a list. Lists are read-only.
- Sharing a drawing between people. Each browser keeps its own.

## Measured

`demo/scripts/try-drawings.ts` asks Haiku 5.5 for five drawings of each of five tools.
In the last run 22 of 25 passed at once, 24 passed within three tries, and the median wait was 5.4 seconds.
No drawing that passed in Chromium failed in WebKit.

## Why the frame allows scripts

WebKit ignores click and input listeners in a frame whose sandbox leaves out `allow-scripts`.
The frame therefore allows them, and its policy blocks every script instead.
A browser test serves the page with no policy of its own and holds that a hostile drawing runs nothing and reaches nothing.
