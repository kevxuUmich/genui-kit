# AGENTS.md

You maintain this codebase. You are not visiting it.
The next agent will copy whatever you leave here, so leave only code you want copied.

## Layers

The package is four layers, one per entry it exports, and lint holds the boundaries between them.

| Folder | Ships as | Builds on |
|---|---|---|
| `src/core` | `@kevinxu-cmd/genui-kit` | nothing: pure, runs anywhere |
| `src/server` | `@kevinxu-cmd/genui-kit/server` | core |
| `src/react` | `@kevinxu-cmd/genui-kit/react` | core |
| `src/cli` | the `genui` bin | core, server |

- Every model call goes through the `classify`, `write`, `generate`, `pick`, `style` and `draw` bindings; only `src/server/typesafe.ts` and `src/server/claude.ts` import a model SDK, and lint holds it.
- Effects and timers live in `src/react/use-*.ts` hooks. A component derives what it needs during render, resets with `key`, and acts in its event handlers.
- The package ships behaviour and unstyled parts. Styling comes from the app through `className`; only `src/react/kit` carries a look, in the optional `kit.css`.
- A file stays under 300 lines and a function under 60. Past that, split by what each part does.

## When something goes wrong

When you make a mistake or someone corrects you, make sure it can't happen again.
Try these in order and stop at the first one that works:

1. Change the code so the mistake can't be written: remove the export, narrow the type, move the file.
2. Add a check that fails on it, with a message that says what to do instead: a rule in `eslint.config.mjs`, a house rule in `eslint-rules/` with its test, or a test.
3. Only if neither is possible, add one line under "Judgment" below.

Answer a correction with code or a check, never with a comment or a paragraph of prose.

## Lint is the rulebook

Each lint message says what to do. Do that.
Fix the violation itself. CI fails if `eslint-suppressions.json` exists, so `eslint --suppress-all` is never the way through.
A real exception goes next to the code as `// eslint-disable-next-line <rule> -- <reason>`.

## Comments

The code carries none. `genui/no-comments` fails on every comment except a license header at the top of a file, a bare `https://` link to an outside bug or spec, and lint or TypeScript directives.
What a comment would say goes in a name, a type or a test. Git records when and why.
A workaround that needs a justification is either made the API or removed.
Files ported from Shapeshift keep its MIT notice as their license header.

## Patterns

- Never leave a workaround in place. The next agent will read it as the house pattern.
- When you replace a pattern, remove the old one in the same change, or add a rule that stops new uses.

## Judgment

These can't be checked yet. Each is a check waiting to be written.

- A decision result and every preview's input are plain JSON: an action id and `fields`, never a React element or a function.
- A new dependency is pinned to a release at least two weeks old.

## Verify

Don't call a change done from the diff alone.

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run eval`, and `npm run site:e2e` when the site changes.
- After changing an action's wording, run `npm run eval -- --online` and keep every margin above 0.15. After changing `src/server/view-prompt.ts`, build and run `node --env-file=demo/.dev.vars node_modules/.bin/jiti demo/scripts/try-views.ts`; for `src/server/style-prompt.ts` or `pick-input.ts`, run `try-cards.ts` the same way, and for `src/server/draw-prompt.ts`, `try-drawings.ts`.
- Run `npm run demo` and check each state the change touches: input, ghost, choose, committed, the open card and its panel, and the tool preview.

## This file

Keep it under 70 lines, with no dates, names or history.
If a line here could be a check, make it a check and delete the line.
