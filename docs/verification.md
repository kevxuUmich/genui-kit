# Verifying a checkout

Use Node 22, version 22.22 or newer, and run `npm ci` at the repository root.
The checks below use local sample data and run without model credentials.
The first install, browser download and Docker image pull need network access.

| Command | What it checks |
|---|---|
| `npm run check` | Lint, types, the npm tarball, unit and integration tests, offline evaluation, production bundle sizes and local timings |
| `npm run e2e` | The built demo in Chromium and WebKit, including keyboard input, pointer gestures, accessibility and interaction latency |
| `npm run test:visual` | Desktop and phone screenshots in pinned Linux Chromium |
| `npm run test:mutation` | Whether tests catch changes to decisions, card state, asynchronous replies and execution |
| `npm run test:budgets` | The packaged consumers and archive limit followed by a production demo build, bundle sizes and timings |

Run the demo build commands one at a time in a checkout because they share `demo/dist`.
CI uses separate checkouts for the main checks, screenshots and mutation testing.
All three jobs must pass before the existing deployment job can run.

## Package and concurrency checks

`npm run test:package` installs one tarball in five temporary projects.
Two have no optional peers, one of them for the Gemini classifier, which needs none, and the others exercise the React, Claude and TypeSafe integrations separately.
The check compiles and runs ESM and CommonJS consumers with strict declaration checking and exercises the installed CLI.

`npm test` replays synthetic writer responses against the demo's fill cases without credentials.
The concurrency tests control when each reply arrives.
To replay a particular order, use its test name, for example `npm test -- test/react/schedules.test.tsx -t "current > obsolete > error"`.

## Browser checks

Install the browsers with `npx playwright install chromium webkit`.
On Linux, use `npx playwright install --with-deps chromium webkit` if the host needs system libraries.
The preview server uses port 4181 by default.
For a focused run on a different port, use `GENUI_PREVIEW_PORT=4271 npm run e2e -- accessibility --project=webkit`.

The card cases in `demo/visual/cases.ts` cover every action at card and panel sizes in compose, approve and record modes.
They also exercise long values, loading, missing fields, ambiguous recipients, a refused run and an uncertain run.
Add new card kinds to this list and to the fixtures in `demo/src/harness/scenarios.ts`.
The fixture check compares the cases with the card directories and the configured actions.

The view cases in the same file cover each kind of part, long and negative values, and a view that is building, cut off or not built.

The accessibility tests scan both color schemes at desktop and phone widths with axe's WCAG A and AA rules.
They also exercise the real composer, preview and approval feed.
Use the failing selector and rule link to reproduce an issue, then inspect focus order, announcements and readability with a keyboard and screen reader.
An automated pass covers only the rules and states exercised.

Playwright retains a trace on failure.
Open a trace with `npx playwright show-trace path/to/trace.zip` or download the browser failures artifact from CI.

## Screenshot review

Start Docker with support for Linux AMD64 containers.
The runner pins the browser image by digest, fixes the clock, locale, time zone and scale, and serves the built client from local files with networking disabled.
The normal command mounts the baselines read-only and fails on missing images or any differing pixels above Playwright's configured color threshold.

1. Run `npm run test:visual` and inspect the expected, actual and difference images under `demo/test-results/visual/results` or in the CI artifact.
2. Fix unintended changes in the component or fixture.
3. For an intentional change, regenerate just the affected cases, for example `npm run visual:update -- --grep 'mail-panel-long'`.
4. Review the changed PNGs in `demo/visual/baselines` and run the comparison again before including the images in the change.

When updating Playwright, update the matching image tag and digest in `scripts/visual.mjs` and review both sets of baselines.

## Mutation testing

Stryker runs the core, React and server Vitest tests that import the selected modules.
The modules and the 90% minimum overall score are in `stryker.config.mjs`.
The command also fails if no mutations ran or a compilation or runner error prevented scoring.
Open `coverage/mutation/index.html` for line-level results or inspect `coverage/mutation/report.json` for a machine-readable report.
CI keeps both reports.

Start with surviving changes that affect a user's choice, the ownership of an edit, cancellation of a request or the number of times an action runs.
Reproduce the difference through a public entry point and add an assertion for the observable result.
Review uncovered lines, timeouts and runner errors separately.
A timeout can indicate that a mutation made a loop infinite.
Some surviving mutations have identical observable behavior, such as removing a shortcut that skips unchanged text.
Use the timing checks to detect the loss of that shortcut.

## Size and speed

The package check caps the actual compressed npm archive at 162,000 bytes.
`scripts/bundles.mjs` bundles each ESM export separately with esbuild, leaving optional peers external, then measures gzip bytes.
It also sums independently gzipped files for the production demo's JavaScript, CSS and Worker.
An export with no budget, a missing asset group or a test harness in the production build fails the check.

After warmup, `scripts/timings.mjs` reports the median and checks the 95th percentile for each local workload.

| Workload | Limit |
|---|---:|
| Offline classification and reduction at every prefix of one evaluation message | 3 ms per message |
| Revising one character in a 2,000-character forced choice | 1 ms |
| Local streamed fill through a confirmable card | 3 ms |

The browser test uses one warmup and seven fresh pages per browser.
The median from the last keystroke to Review must stay within 500 ms and the median from Enter to enabled confirmation within 300 ms.
These checks include local routing and DOM updates.
Live model latency depends on the provider and network.
Investigate regressions on an idle machine and compare equivalent builds before revising a limit.
