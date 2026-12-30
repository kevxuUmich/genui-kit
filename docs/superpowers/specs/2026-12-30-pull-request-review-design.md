# Pull request card: read it, then approve it

## Why

A review is a decision about someone else's work, so it belongs with the person.
Before approving, people read the description and then the code.
The card puts both in one place, so a review an agent prepared or a request typed in the composer can be finished without leaving the app.

## What the person sees

The inside of the card looks like GitHub.
The header, the buttons and the reason it stopped are the demo's own, as on every card.

```
Review Sam Rivera's pull request          as you@company.example
----------------------------------------------------------------
company / api
Rate limit the invite endpoint #482
(Open) sam-rivera wants to merge 2 commits into main from limit-invites

[Conversation]  Files changed 3
----------------------------------------------------------------
sam-rivera commented 2 hours ago                          Author
  Why, what it does, a screenshot of the result, how to test it
----------------------------------------------------------------
[ Leave a comment                                              ]
( ) Comment      (o) Approve      ( ) Request changes
----------------------------------------------------------------
Stopped because you always decide this.     Ask agent  [Approve]
```

- **Conversation** is the description, with its headings, lists, code and pictures.
- **Files changed** is the diff in one column, with the first file open and the rest a click away.
It has old and new line numbers, colored code, and a darker mark on the words that changed within a line.
- **The review** stays below both tabs.
On a wide card it is pinned while the tab scrolls, and on a narrow one it follows the content, because pinned it would cover the code.
- **The main button** says what will happen: Approve, Request changes or Comment, and Submit review while nothing is chosen.
- **In Chat Assistant**, the side panel shows every file open.
- **With no pull request named**, the card lists the ones waiting for a review to pick from.
Two matches show as the usual "which one?" chips.

Like the other cards, it uses sample data and sends nothing to GitHub.

## Goals

- "approve sam's rate limit PR" opens the card on that pull request with Approve chosen.
- An agent's prepared review waits first in Agent Home, and can be read, changed and confirmed there.
- The card folder can be copied into an app that supplies real pull requests.

## Not included

Comments on single lines, merging, check results, the "Viewed" box, side by side diffs, replies, and other people's reviews.

## Approaches

**Layout**

1. **Two tabs, Conversation and Files changed (picked).** Shorter, and the shape people know from GitHub.
A person can approve without opening the code, as they can on GitHub.
2. **One scroll.** Always shows code before the decision, but makes a tall card.

**A comment that is only sometimes required**

GitHub needs a comment for Request changes and Comment, and not for Approve.
A field here is either always required or never.

1. **Let `required` be a function of the other fields (recommended).**
The config gives a function that asks for a comment once Request changes or Comment is chosen, and the browser and the server both apply it.
This adds to the published package, so other apps get it in the next release.
2. **Put the choice and the comment in one field that is empty until both are valid.** No package change, but a half-written comment has nowhere to live, and it is lost when the choice changes.
3. **Check it only in the card.** The server would then accept an empty Request changes.

## Rules

- **It always asks.**
The action is marked `alwaysAsk`, like a stock trade, so no limit can cover it.
A limit can say "ten times, to Sam", but not "only small changes", and that is too loose for approving code.
- **Approve is chosen only when the request or the agent says so.** Otherwise nothing is chosen and the button stays disabled.
- **A comment is only ever the person's own words.**
It is copied from what they typed after a colon, after "saying", in quotes, or after a comma when the review needs one.
Without that it stays empty.
The model is never asked to write it: tried on real messages, it praised changes nobody had read.
- **Confirm in Agent Home is disabled while a required field is empty.**
Today it stays enabled on every approval card and the server rejects the run, so this fixes all of them.
- **A review belongs to the version that was read.**
The chosen pull request carries its latest commit.
If the author has pushed since, the card says so and shows no choice as made, and choosing again ties the review to the version on screen.
The server refuses a review of an older version.
The sample data never changes, so this shows only in the test harness.
- **The description is somebody else's text.**
It is drawn as text, never as HTML.
Pictures appear only when the app supplies them, so a description cannot load an address of its own.

## The parts

| Part | What it does |
|---|---|
| `demo/cards/pull-request/` | The card, its logic, styles, fixture and tests, using only React and genui-kit |
| `demo/src/data/pulls.ts` | Three sample pull requests, their lookup, and the check for an older version |
| `demo/src/genui.config.ts` | The action `review_pull_request`, tool `github_review_pull_request` |
| `src/core`, `src/server` | `required` as a function, with its tests and docs |
| `demo/src/screens` | The button text, the disabled Confirm, the icon, the example and the Agent Home item |

The action has three fields.

| Field | Kind | Required |
|---|---|---|
| `pull` | entity, looked up by title, author or number | Always |
| `verdict` | parsed: `Approve`, `Request changes` or `Comment` | Always |
| `comment` | parsed: only words the person wrote | With `Request changes` or `Comment` |

The description and the diff arrive as card context and are never part of the fields.
The diff is the patch text GitHub's API returns for each file.

## My calls, not discussed

- **Fonts:** the inside of the card uses GitHub's fonts, agreed on the mockup, and the design system page will list it as an exception.
- **Colored code** covers TypeScript and JavaScript with a small highlighter in the card folder, because cards cannot import a library.
Other languages show the same diff in one color.
- **The description** supports paragraphs, headings, lists, bold, inline code and pictures.
Anything else shows as plain text.
- **A file with no patch**, such as a picture or a very large file, says there is no preview.
- **Copied card folders** need the package version that has the new `required`.

## Checks

- Unit tests for the diff reader, the highlighter, the description, the version rule and `required`.
- Browser tests for the tabs, the required comment, the button text and picking a pull request, by pointer and keyboard, in Chromium and WebKit.
- Accessibility scans and screenshots of the card and panel, light and dark, desktop and phone.
- New held-out phrases in `demo/genui.eval.json`, including ones that must not open this card, such as "tell the team the PR is approved".
- The online evaluation, with every margin above 0.15.
It calls real models, and so does recording the new example for the offline demo.
