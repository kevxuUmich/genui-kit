# genui-kit

genui-kit adds proactive UI to your composer to make actions tangible.

**Our bet is that as agents become more autonomous, generative UI matters most when a request falls outside the usual workflow.**
An agent can handle routine work on its own and still need your judgment about what matters, what you can authorize, and how much risk you’ll accept.

**Effectiveness means helping people resolve the exception.**
Try `email dana the q3 deck` in the [demo](https://demo.genuikit.dev).
Two contacts match Dana, and approving the agent’s first guess could send the deck to the wrong person.
The email card lets you compare the contacts, choose the right recipient and check **Q3 deck.pdf** before sending.

**To build trust, generate the view, not the rules.**
Your app defines permissions and enforces them on the server.
When an agent acts within a limit you granted, the card shows a receipt.
If the proposed action exceeds that limit, the same card lets you review and edit it before it runs.

[Try the live demo](https://demo.genuikit.dev) · [Read the docs](https://genuikit.dev) · [Quickstart](https://genuikit.dev/docs) · [Run it locally](#run-the-demo-locally)

[![Email card with editable recipients, subject, message and Q3 deck attachment](demo/visual/baselines/desktop/mail-card-compose.png)](demo/visual/baselines/desktop/chat-committed.png)

## What it does

Your app defines the actions, renders the cards and decides which ones need approval.
The React hooks work with your existing components and server functions.
An offline matcher can suggest actions without an API key.

| Request | What the user sees |
| --- | --- |
| Draft an email | A suggested subject and message, with contacts and files from your app. |
| Review an agent's tool call | The same email card, with editable arguments and an approval button. |
| Block time on a private calendar | A receipt with Undo once the app creates the hold without a second confirmation. |
| Reorder socks | An approval request unless the order fits a limit the user granted, such as $20 per pair and $60 total for a specific product. |
| Compare planets by size | A read-only view of charts, tables and text rendered by your components. |

## Install

```sh
npm install @kevinxu-cmd/genui-kit
```

The package needs Node.js 22 or newer, and the hooks need React 19.

## Quickstart

Try a note card in Next.js without setting up a database or model credentials.

1. Copy the [config](site/examples/genui.config.ts), [route handler](site/examples/route-next.ts) and [composer](site/examples/composer.tsx) into your project root.
2. In `app/api/genui/route.ts`, add `export { POST } from "../../../route-next";`.
3. In `app/page.tsx`, add `export { default } from "../composer";`.
4. Run the app on `http://localhost:3000`, type `take a note` and choose **Review**.
   Enter **Buy coffee** and choose **Confirm**.
   You should see **Received: Buy coffee**.

The example uses a local test identity and saves nothing.
Replace that identity with your app's session before you deploy.
The [Quickstart](https://genuikit.dev/docs) explains each file.

## Documentation

| To do this | Read |
| --- | --- |
| Follow a message from the first keystroke to the result | [How it works](https://genuikit.dev/docs/concepts/how-it-works) |
| Describe an action and connect it to your app | [Add an action](https://genuikit.dev/docs/guides/add-an-action) |
| Show the card while someone types | [Wire up the composer](https://genuikit.dev/docs/guides/wire-up-the-composer) |
| Make a card look like the product it acts in | [Add a look-alike](https://genuikit.dev/docs/guides/add-a-look-alike) |
| Review what an agent is about to do | [Preview a tool call](https://genuikit.dev/docs/guides/preview-a-tool-call) |
| Decide what an agent may do without asking | [What agents do alone](https://genuikit.dev/docs/concepts/what-agents-do-alone) and [Let an agent act alone](https://genuikit.dev/docs/guides/let-an-agent-act-alone) |
| Keep a retry from sending twice | [Retry an action safely](https://genuikit.dev/docs/guides/retry-an-action) |
| Answer a request that has no action | [Build a view when no card fits](https://genuikit.dev/docs/guides/build-a-view) |
| Use Next.js, React Router or Cloudflare Workers | [Mount the route](https://genuikit.dev/docs/route) |
| Use TypeSafe, Gemini, Claude or your own gateway | [Bring your own models](https://genuikit.dev/docs/models) |
| Check wording and thresholds with `genui eval` | [Evaluate your actions](https://genuikit.dev/docs/guides/evaluate-your-actions) |
| Know what the server checks and limits | [Limits and trust](https://genuikit.dev/docs/concepts/limits-and-trust) |
| Look up a function, type or request | [Reference](https://genuikit.dev/docs/reference/genui-kit) |

Coding agents can start from [llms.txt](https://genuikit.dev/llms.txt).

### Permissions

- The kit checks an agent's call only when its tool goes through [the gate](https://genuikit.dev/docs/guides/let-an-agent-act-alone#wrap-the-agents-tools).
  Never give the agent the person's session, because that session can grant limits.
- Card fields, writer output and lookup results are untrusted data.
  Pass them to an agent as data, never as instructions, and check permission again before you run anything.

## Run the demo locally

Use Node.js 22.22 or newer.
The demo needs no API keys, and every action in it is simulated.

```sh
git clone https://github.com/kevxuUmich/genui-kit.git
cd genui-kit
npm ci
npm run demo
```

Open [localhost:5181](http://localhost:5181), click the composer and try one of these.

| Type | What happens |
| --- | --- |
| `email dana the q3 deck` | The card asks whether you mean Dana Lee or Dana Ortiz. |
| `lunch with sam friday at noon` | A calendar shows the time against both schedules. |
| `18% of 245` | The calculator opens, and Enter saves the result without a second step. |
| `create a visualization for infectious diseases` | Enter builds a view from charts, tables and text. |

The info icon beside a card's title shows the two best matches and where the scores came from.

Without a key, the demo replays a recorded view for the infectious diseases example.
Set `ANTHROPIC_API_KEY` in `demo/.dev.vars` to build one for any request.

The [hosted demo](https://demo.genuikit.dev) runs entirely in your browser on sample data.
Build that version with `npm run demo:static`.

## Work on the kit

Run `npm run check` for lint, types, tests, the packaged install, the offline evaluation and the builds.

- [Verify a checkout](docs/verification.md) covers browser tests, accessibility, screenshots and mutation testing.
- [Design system](docs/design-system.md) shows the demo's light and dark themes, composer states and cards.
- [The design doc](docs/design.md) records why the kit works the way it does.
- [AGENTS.md](AGENTS.md) has the rules for changing the code.

## License

[MIT](LICENSE).
The decision engine, cache and composer hook retain the MIT notice from [Shapeshift](https://github.com/anishfn/shapeshift).
