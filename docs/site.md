# genui-kit site: design

## Intent

genui-kit gets one public website, landing page first, modelled on a2ui.org.
It explains the package and the product, documents how to use both, shows the design system as a live component library, and makes visible how the UI is generated and governed.

It serves two readers.
The first is a visitor or developer learning genui-kit and putting it in an app.
The second is the maintainer, and the coding agents working with them, building the UI: they need to see every component, see where each is used, and edit quickly.

Before the site, the README was one long page, `docs/design.md` was an 800-line internal design doc, nothing showed the components, and the governance lived in config files a visitor never opened.

Scalability is the goal throughout: clear organization, categories a newcomer understands, and anything reachable in under three clicks.

## Goals

1. A landing page that tells the story in the seven sections agreed in the wireframe, with the stacked hero.
2. Three areas, each with its own sidebar: Docs, Design system and Governance, with the pages agreed in the sitemap.
3. Every page in the Design system has live previews: foundations show their tokens applied, every primitive, component and look-alike shows every state, screens run live, and the Overview shows every component at once.
4. One page template for every component: its states, where it is used, how it is built and how it is governed, with links to its source.
5. Every page that states a fact about the code (a token, a prop, a lint rule, a check, an export) is generated from the code or held to it by a test, so the site cannot disagree with the code.
6. Every page is at most two clicks from the home page, header then sidebar, and one search away; a test holds the two clicks.
7. A fast edit loop: with the site running locally, editing a component, its CSS or a token updates every page and preview that shows it.
8. Agents can read the whole site: `llms.txt`, an `llms-full.txt` per area, and each page as Markdown.

## Non-goals

- The site's visual design: that is the next phase, and until then the site wears Fumadocs' neutral theme with as few changes as possible.
  One choice is made now, by the maintainer on 2026-12-18: base text is 13px, as in the demo's redesigned workspace.
  It is set on the body as `0.8125rem` rather than by shrinking the root, so Tailwind's rem spacing keeps its size and a reader's own browser text size still scales it.
- Fixing the design system's gaps the library will show: the demo has no type scale (10 font sizes from 9px to 23px), only 23 of its 86 corner rules use the radius scale, and its buttons, chips and avatars are CSS classes rather than components.
  The library shows each as it is; fixing them is design-phase work.
- Changing the package's API or the demo's behaviour, beyond the two seams named under "Previews": a screen can be handed a transport and a scene.
- Versioned docs, translations, a blog, community pages, hosted search and analytics.
- Live model calls from the site: it runs on recorded replies, and the live demo stays where it is.

## Anti-goals

It fails, even if it works, if:

- a page says something about the code that is not so: a token, prop, rule, check or export that differs from the source;
- a preview looks different from the product, because the site's own CSS reaches into a component, or the component's CSS into the site;
- anything on the site calls a paid model;
- adding the fiftieth component needs a reorganization, or a hand-edited list somewhere besides the component's own entry;
- a page can only be found by search, or sits more than two clicks deep;
- the card states exist twice, once for the screenshot tests and once for the library, and drift;
- it names a private project or carries a private app check: genui-kit stays standalone.

## Constraints

- It lives in the public genui-kit repo as a new npm workspace, `site/`, beside `demo/`.
- It follows the repo's rules: `AGENTS.md`, the lint config, strict TypeScript, no comments in code, and every new dependency pinned to a release at least two weeks old.
- The demo's redesign lands on `main` first, and the parts that depend on it wait for it (see Order of work).
- Fumadocs needs React 19.2 and the repo pins 19.1.10.
  The repo moves to one React 19.2 release in one change, in the root and in `demo/`, because the previews render the demo's components with the site's React and two copies of React break hooks.
- Fumadocs UI needs Tailwind CSS 4.
  Tailwind styles the site's own chrome only and never reaches a preview.
- The site is static: prerendered at build and served as files, so nothing on it needs a server at run time.
  Fumadocs features that need one (Ask AI, its MCP server, Markdown by `Accept` header) are out.
- No paid API call happens without the maintainer's go-ahead, in the build, the tests or the site.
- The maintainer's writing rules hold for every page: one sentence per line in Markdown, and no em dash.

## Approaches considered

| Approach | Why not, or why |
|---|---|
| Astro with Starlight, what a2ui.org runs on | Proven for this shape, but the components would be islands in a non-React site, built by a second toolchain. |
| Storybook 11 as the library, alone or embedded in the site | The standard workshop, and 11 adds Claude Code and Codex skills. But a visitor gets a second app with its own sidebar and search, embedded stories are framed pages, and the card states would be written a second time. The maintainer wanted everything visible to visitors in one place. |
| Fumadocs or Nextra on Next.js | Common for React library docs, but brings Next.js into a Vite repo, needs an adapter on Cloudflare, and Nextra has not shipped in a year. |
| Docusaurus | The most mature, but its own webpack build would duplicate the demo's setup. |
| A hand-built Vite, React and MDX site | Total control, but search, sidebars and page navigation become ours to build and keep scaling. |
| Hosted, such as Mintlify | Builds on the host's service, so the library could not run the repo's components. |
| **Fumadocs on React Router, with the library built into the site** | **Chosen by the maintainer on 2026-12-18.** React throughout, on the same Vite toolchain as the demo, so the real components render as they are; sidebars grow from folders; search and `llms.txt` are built in. |

## The site

### Workspace

- `site/` is a React Router app in framework mode, prerendered (`ssr: false` with `prerender`), with Fumadocs (`fumadocs-core`, `fumadocs-ui`, `fumadocs-mdx`) and Tailwind CSS 4.
- It reaches the demo's components and the package's source through the same aliases the demo uses (`demo/aliases.ts`), so it needs no package build, as the demo does not.
- Root scripts: `npm run site` (dev), `npm run site:build`, and `npm run site:check`, which the root `check` and CI run.
- Versions: each is the newest release at least two weeks old on 2026-12-18, the rule for every new dependency: Fumadocs core and UI 16.19.11 with Fumadocs MDX 15.6.6, React Router 8.5.3, Tailwind CSS 4.3.5 and React 19.2.9.
  Fumadocs 17 is left out, because its first release, 17.0.0, was deprecated as published by accident.

### Header and areas

The header is on every page: `genui-kit · Docs · Design system · Governance · Search ⌘K · GitHub`.

Each area is its own sidebar, showing only its own pages, with every group open, so a reader sees the whole area at once.
Each area's header link lands on its first page.
URLs are `/docs/...`, `/design-system/...` and `/governance/...`.
Fumadocs' root folders, which give each folder its own sidebar, are the expected way to do this; the builder may use three collections instead if root folders do not fit.

### Docs

For developers putting genui-kit in an app, and anyone learning how the product works.

- **Get started:** Quickstart (five minutes from install to the first card), Tour the demo (how to use the product: Agent Home, Chat Assistant, the nine actions, the keys, the decision line, settings), When to use genui-kit.
- **Concepts:** How it works, The agent system (decide, fill, approve: who does what), What agents do alone (the rule, and the limits a person grants), The decision (the System One model, thresholds, the offline matcher, pins), The fill (the writer, lookups, field kinds), Cards and look-alikes, The composer's states, Corrections, Limits and trust.
- **Guides:** Add an action, Wire up the composer, Add a look-alike, Preview a tool call, Let an agent act alone, Retry an action safely, Build a view when no card fits, Evaluate your actions, Mount the route (Next.js, React Router, Cloudflare Workers), Bring your own models.
- **Reference:** `@kevinxu-cmd/genui-kit`, `@kevinxu-cmd/genui-kit/server` (with the bindings entries), `@kevinxu-cmd/genui-kit/react`, the CLI, and the protocol (every request and reply).

Sources: the README's sections and `docs/design.md`, adapted.
Add a look-alike is `docs/add-a-look-alike.md` and Retry an action safely is `docs/idempotency.md`, each rendered from its file (see "Pages rendered from their files").
Tour the demo, When to use genui-kit and The agent system are new writing.

### Design system

The component library: every part of the UI, live, in every state, and where it is used.

- **Overview:** every component at a glance, each linking to its page.
- **Foundations:** Typography, Colors, Rounding, Elevation and Motion.
  The last two are added because their tokens already exist (`--shade`, `--ease`).
- **Primitives:** the shared parts the screens are built from.
  Today those are `SymbolIcon` and `AgentMark` as components, and buttons (`.btn`, `.icon-btn`), pills, chips and avatars as CSS classes.
- **Components:** Composer, Suggestions, Decision line, Card frame, Panel, and the redesign's Feed item, Agenda, Sidebar, Details and Record.
- **Look-alikes:** Mail, Message, Event, Time off, Issue.
- **Screens:** Agent Home, Chat Assistant, Settings.

The exact list under Primitives, Components and Screens is whatever the redesign leaves on `main`; the registry below is where it is decided.

### Governance

How the UI is generated, what style it follows, and the rules and checks that hold it there.

- **Overview:** the chain from the design doc to a rule to a check.
- **How the UI is made:** How the UI is generated (what a model may decide and what it never does: it picks an action and fills fields, and the app's own code draws every card), Design style (the principles every screen follows: look-alikes resemble a kind of tool without copying any product, no product's name, logo or colours, calm while the person types, reduced motion), The design doc (`docs/design.md`, whole, and how decisions are recorded).
- **Rules:** Agent rules (`AGENTS.md`), Lint rules (generated), Layers (generated: what may import what).
- **Checks:** What CI runs (generated), Verify a checkout (`docs/verification.md`: package, browser, screenshot, mutation, size and speed checks), The eval (how decisions are measured).
- **Contributing:** Make a change (what has to pass).

A card cannot import shared primitives, by a lint rule, because a card copies into an app whole.
The library says so on every look-alike page, since it explains why the cards carry their own buttons and chips.

### Landing page

A React route with Fumadocs' home layout, which is the header without a sidebar.
The sections are:

1. **Hero, stacked:** a centred headline, the subhead, Get started (to Docs › Quickstart), Try the demo (to the live demo), and `npm install @kevinxu-cmd/genui-kit` with a copy button.
   Below it, the whole demo workspace, live, full width, with Agent Home and Chat Assistant switchable, playing the demo's scenes.
2. **Works with:** TypeSafe Jev, Gemini Decisions or offline to decide; Claude to fill; Next.js, React Router and Cloudflare Workers to run in.
   Each links to its guide.
3. **How it works:** four steps, Type, Decide, Fill, Confirm, linking to Docs › Concepts › How it works.
4. **Five actions, five look-alikes:** a tab per action, each with the phrase typed, its decision line and its look-alike live, linking to Design system › Look-alikes.
   Each tab is the Chat Assistant handed that action's scene, the same mechanism as a component's uses.
5. **The agent system, decided not written:** a diagram of the pipeline and the agent's tool call, beside a comparison of a model writing the UI with a model choosing from the app's actions, linking to Docs › Concepts › The agent system.
6. **Governed by design:** three tiles, Design system, Rules and Checks, each with a count generated from the code (components, lint rules, checks) and a link to its area.
7. **Closing call to action:** "Put a card above your composer", Run it in 5 minutes, Read how it works.

The footer links Docs, Design system, Governance, GitHub, npm and `llms.txt`, and names the licence, MIT.

The wireframe's words are drafts.
The build writes the copy in the README's plain voice, and the maintainer reviews it before the site is deployed.

## The component page

One template, filled from each component's registry entry:

1. **Title and purpose:** one line, with Source (GitHub, at the deployed commit) and, while running locally, Edit locally.
2. **States, live:** every state from the registry, as a grid of previews, with toggles for Card and Panel (look-alikes), Light and Dark, and Desktop and Phone.
3. **Where it's used:** each screen it appears in, as a live preview of that screen in the state that brings the component up (the time-off card after its phrase is typed, the record after a confirm), linking to that screen's page.
4. **How it's built:** its props, generated from its TypeScript type, and the tokens its CSS uses, generated from the CSS.
5. **How it's governed:** the lint rules that apply to its files, generated, and the checks that cover it: its screenshots, its unit tests and the browser specs that exercise it.

A screen's page works the other way round: the screen runs live, and an inspect toggle outlines each component in it, names it, and links to its page.
The inspector finds components by the root selector each registry entry declares, so the demo's components need no attributes added for it.

A foundation page shows every token with its value in both themes, a live specimen in the demo's CSS, and its coverage: how many rules use the token and how many use a literal instead.
Colors also shows the contrast of each text token over each surface, in both themes.

## Previews

Every preview is an iframe of the site's preview route, `/preview/...`.
That route loads the demo's CSS and nothing of the site's, and renders one thing: a component in a state, a screen, a foundation specimen, the Overview grid or the hero workspace.

- The iframe is what keeps a preview identical to the product: neither the site's CSS nor Tailwind's reset can reach in, and the demo's CSS cannot reach out.
  So the site's global CSS is loaded by its page layouts, never by the root route the preview shares.
- It makes the toggles simple: the iframe's width is Desktop or Phone, and a query parameter sets the colour scheme.
- Each preview sizes its iframe to its content by `postMessage`, and iframes below the fold load lazily.
- The Overview is one iframe holding every component's default state, not one iframe per component.
  Its links open the component's page in the top window.
- Every preview runs on the demo's `localTransport`, the recorded classifier and writer, so nothing on the site calls a model.
- Two seams in the demo, and only these two: a screen can be handed a transport, and a screen can be handed a scene.
  The demo's scenes are already lists of steps (`demo/src/scenes/script.ts`: type, key, pick, confirm, approve), so a preview builds the scene that brings a component up, such as typing one of the five suggestion phrases, which the recordings already answer, and then confirming.
  A still preview shows the scene's last frame, as reduced motion does.
  The plan adds either seam only if the redesigned screens do not already take one.
- Every preview route is prerendered for every entry and state, so it works on the static host.

## The registry

One list of everything in the library, in `demo/`, next to what it describes.
Each entry names the component, its category, its purpose in a line, its source files, its root selector, its states and its uses.
A use is a screen and the scene that brings the component up in it; a component a screen shows at rest has an empty scene.

- The look-alikes' states are the ones the screenshot tests already render (`demo/visual/cases.ts`, built by `demo/src/harness/scenarios.ts`), and the plan makes both read them from one place, so a state added once is in the screenshot tests and the library.
- A test fails when a component file in `demo/src/screens/` or `demo/cards/` has no entry, when an entry has no page or no preview, when a declared root selector matches nothing in its preview, or when a declared use, played to its last frame, does not show the component's root selector in that screen.
- Adding a component is adding its entry: its page, its previews, its place in the Overview and the sidebar, and its search entry all follow from it.

## Generated pages

Each generator runs at build and in dev on change, and the build fails if one throws.

- **Reference:** each entry's exports, their declarations read with the repo's TypeScript by `site/generate/api.ts`.
  A test fails when a name exported from `src/core/index.ts`, `src/server/index.ts`, `src/react/index.ts` or a bindings entry is missing from its reference page.
- **Foundations:** read from `demo/src/tokens.css`: each custom property, its light and dark values from `light-dark()`, the tokens it mixes from, and overrides under media queries such as `--radius-button` on a coarse pointer.
  Coverage and the type sizes in use come from scanning the demo's CSS for `var()` references and literals.
- **Lint rules and Layers:** read from `eslint.config.mjs` through ESLint's own API, so a rule shows with the files it applies to and the message it gives.
  Each rule's plain-English message is the page's text.
  A component's "rules that apply" is ESLint's resolved config for its files.
- **What CI runs:** read from `.github/workflows/checks.yml`, each step with the npm script it runs.
- **Landing counts:** the numbers of components, lint rules and checks, from the same sources.
- **The package's name:** every install command and import on the site reads the name from `package.json`.

## Pages rendered from their files

A document the repo already keeps is shown on the site from the file itself, whole, never adapted into a second copy:

| File | Page |
|---|---|
| `AGENTS.md` | Governance › Agent rules |
| `docs/design.md` | Governance › The design doc |
| `docs/verification.md` | Governance › Checks › Verify a checkout |
| `docs/add-a-look-alike.md` | Docs › Guides › Add a look-alike |
| `docs/idempotency.md` | Docs › Guides › Retry an action safely |

- The files stay plain Markdown that reads the same on GitHub and npm: no site-only syntax in them, and the site supplies anything else, such as a sidebar title, from outside the file.
- They stay where they are, the two the package ships stay in its tarball, and the README's links to them do not change.
- Design style is new writing, kept short, linking to the design doc's sections for the detail rather than restating them.

## Search and agents

- Fumadocs' static search over all three areas, built at build time and opened with ⌘K.
- `llms.txt`, an `llms-full.txt` per area, and each page as Markdown, all prerendered.

## The edit loop

- `npm run site` serves the site with hot reload.
  Because it imports the demo's source directly, editing a component, its CSS or a token updates every page and preview that shows it.
- Edit locally, shown only in dev, opens the component's file in the editor through the dev server's open-in-editor endpoint.

## The README

The README is the pitch, the install, the short quickstart and links into the site, so each detail is written once.
`test/readme.test.ts` holds every link in it to a page or a file that exists.
The facts it used to state, every `createHandler` option and the route's limits, are on the site and held to the code by `site/test/facts.test.ts`.
npm shows the README of the last published version, so a change to it reaches npm with the next release.

## Deploy

- The static build goes to Cloudflare as its own project, beside the demo's Worker, which stays as it is.
  CI runs a dry-run deploy, as it does for the demo.
- The site is at `genuikit.dev`, and Try the demo links to the live demo at `demo.genuikit.dev`.
- `www.genuikit.dev` and the first workers.dev addresses redirect there from `redirects/`, which is deployed by hand with `npx wrangler deploy --cwd redirects/site` and `--cwd redirects/demo`.
- The domain, the credentials and the deploy itself are the maintainer's.

## Verification

- CI: lint, with the site in its scope; typecheck; the site's build with every generator and every prerendered page; the tests above.
- No broken internal link or anchor anywhere in the built site.
- The two-click crawl: from `/`, the header's links, then each area's sidebar, reach every page the site builds.
- Axe on the landing page, a docs page, a component page, a screen page and the Overview, in Chromium and WebKit, as the demo's browser tests do.
- Each preview route renders with no console error.
- Unit tests for each generator, on fixtures.

## Order of work

1. **Now, off `main`, touching nothing the redesign touches:** the workspace and the React bump; the header and the three sidebars with every page; the Docs pages; the Governance pages; every generated page except the foundations; search and `llms.txt`; the landing page laid out, with placeholders where its live parts will go; the two-click crawl, the link check, axe and CI.
2. **Once the redesign is on `main`:** the registry; the preview route; every Design system page with its previews; the foundations generators; the landing page's live hero and sections 4 and 6; Tour the demo; the screen inspector.
3. **The maintainer's:** the copy review, the domain, the deploy, and then the README change.

The design phase follows: the site's look, and the design system's gaps the library has made visible.

## Calls made in this design

These are choices the maintainer has not made; each is cheap to change before the plan is written.

- The site is `site/` in the genui-kit repo, built in a worktree off `main`.
- Previews are iframes of a CSS-isolated preview route inside the site, not components rendered into the page.
- The site uses recorded replies only.
- Foundations gains Elevation and Motion pages beside Typography, Colors and Rounding.
- Primitives that exist only as CSS classes are previewed as they are; making them components is design-phase work.
- A component's uses show each screen in the state that brings the component up, through a second demo seam that hands a screen a scene; landing section 4 uses the same seam.
- `AGENTS.md`, `docs/design.md`, `docs/verification.md`, `docs/add-a-look-alike.md` and `docs/idempotency.md` are rendered on the site from their files, whole, and stay where they are.
- So the agreed sitemap's "Screenshots and accessibility" becomes "Verify a checkout", because `docs/verification.md` covers those and more.
- The README is a pointer to the site, and the tests for its facts live with the site.
- Fumadocs' neutral theme stands in until the design phase.
- The whole repo moves to React 19.2 together.
- The site deploys as its own Cloudflare project; the demo stays separate.
- This document moves into the repo as `docs/site.md`.

## Left to the builder

- The registry's file layout and shape, within the requirements above.
- How each generator is written, and which pinned parser it uses for CSS and YAML.
- Whether the sidebars are root folders or separate collections.
- The landing page's final copy, for the maintainer's review.

## Sources

- a2ui.org's structure, read on 2026-12-18: a custom landing page on Astro and Starlight, a docs sidebar of Getting Started, Concepts, Guides, Ecosystem and Specifications, ⌘K search, and `llms.txt`.
- Fumadocs on React Router, read on 2026-12-18 at fumadocs.dev: static builds with `ssr: false` and `prerender`, static search with `staticGET` and `useStaticSearch`, root folders for separate sidebars, `llms.txt` from `@fumadocs/cli feature llms`, `remarkAutoTypeTable` from `fumadocs-typescript`, and the `HomeLayout`.
  Unconfirmed: the minimum React Router version, and how Tailwind's reset is kept off custom components, which the iframes make moot.
- npm versions, 2026-12-18: Fumadocs 17.0.1 (2026-12-15) and 16.20.6, `@react-router/dev` 8.5.5, Storybook 11.0.7 (11.0.0 on 2026-12-01), Astro 7.5.2 with Starlight 0.43.3.
