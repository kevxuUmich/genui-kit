import { canConfirm, initialComposer, missingFields, reduce, uncertainRun, type ComposerEvent, type ComposerState, type FillLine, type JsonObject, type JsonValue } from "@kevinxu-cmd/genui-kit";
import { fixture as event } from "../../cards/event/fixture";
import { fixture as calculator } from "../../cards/calculator/fixture";
import { calculation } from "../../cards/calculator/logic";
import { fixture as venmo } from "../../cards/venmo/fixture";
import { fixture as robinhood } from "../../cards/robinhood/fixture";
import { fixture as amazon } from "../../cards/amazon/fixture";
import { accountFor } from "../bindings";
import { fixture as issue } from "../../cards/issue/fixture";
import { fixture as mail } from "../../cards/mail/fixture";
import { fixture as message } from "../../cards/message/fixture";
import { fixture as timeOff } from "../../cards/time-off/fixture";
import { fixture as pullRequest } from "../../cards/pull-request/fixture";
import { reviewContext } from "../data/pulls";
import { people } from "../data/people";
import config from "../genui.config";

type Fixture = { fields: JsonObject; context: JsonValue | undefined };
const cards: Record<string, { action: string; fixture: Fixture }> = {
  calculator: { action: "calculate", fixture: calculator },
  venmo: { action: "send_money", fixture: venmo },
  robinhood: { action: "trade_stocks", fixture: robinhood },
  amazon: { action: "buy_product", fixture: amazon },
  mail: { action: "send_email", fixture: mail },
  message: { action: "post_message", fixture: message },
  event: { action: "create_event", fixture: event },
  "time-off": { action: "request_time_off", fixture: timeOff },
  issue: { action: "create_issue", fixture: issue },
  "pull-request": { action: "review_pull_request", fixture: pullRequest },
};

const name = "Alexandra VillanuevaMontgomeryHarrington";
const person = { id: "alex", label: name, detail: "alexandra.villanueva@example.com", value: "alexandra.villanueva@example.com" };
const title = "QuarterlyPlanning".repeat(4);
const body = `Please review the changes before Friday.\n\nhttps://company.example/reviews/${title}/overview`;
const long: Record<string, JsonObject> = {
  calculator: calculation("123456789 × (87654 + 210)"),
  venmo: { recipient: name, amount: "12345.67", note: body },
  robinhood: { side: "Sell", symbol: "MSFT", unit: "shares", quantity: "123456.123456" },
  amazon: { product: { ...amazon.fields.product, label: title }, quantity: "999" },
  mail: { to: [person], subject: title, body },
  issue: { assignee: person, title, description: body },
  event: { guests: [person], title },
  message: { channel: { id: "team", label: `#${title}`, detail: "Planning", value: "team" }, message: body },
  "time-off": { note: title },
  "pull-request": { verdict: "Request changes", comment: body },
};

const sam = { id: "sam-chen", label: "Sam Chen", detail: "sam.chen@company.example", value: "sam.chen@company.example" };

export function fill(state: ComposerState, fields: JsonObject, ambiguous = false, loading = false): ComposerState {
  if (!state.card) throw new Error("Open the harness card before filling it.");
  const request = { action: state.card.action, text: state.text };
  let next = reduce(state, { type: "fillStarted", ...request }, config);
  const accept = (line: FillLine) => {
    next = reduce(next, { type: "fillLine", ...request, line }, config);
  };
  accept({ step: "parse", fields, ms: 1 });
  if (ambiguous) {
    for (const query of ["Nora", "Sam"]) {
      const candidates = [...people, sam].filter((candidate) => candidate.label.startsWith(query));
      accept({ step: "lookup", field: "to", query, candidates, ms: 1 });
    }
  }
  if (next.card && !loading) {
    const missing = missingFields(next.card, config);
    accept({ step: "end", complete: canConfirm(next.card, config), missing, picks: ambiguous ? ["to"] : [] });
  }
  return next;
}

export function answer(state: ComposerState, context: JsonValue): ComposerState {
  if (!state.card) throw new Error("Open the harness card before answering its context.");
  const asked = reduce(state, { type: "contextAsked", query: null }, config);
  return reduce(asked, { type: "contextAnswered", query: null, answer: { account: accountFor(state.card.action), context } }, config);
}

export function scenario(params: URLSearchParams): ComposerState {
  const key = params.get("card") ?? "mail";
  const card = Object.hasOwn(cards, key) ? cards[key] : undefined;
  if (!card) throw new Error(`No harness fixture for ${key}.`);
  const { action, fixture } = card;
  const variant = params.get("state");
  const events: ComposerEvent[] = [
    { type: "typed", text: action },
    { type: "forced", action },
    { type: "opened", key: "harness" },
  ];
  const open = answer(events.reduce((state, event) => reduce(state, event, config), initialComposer), variant === "unnamed" ? reviewContext({ pull: null }) : fixture.context ?? null);
  const fields = { ...fixture.fields, ...(variant === "long" ? long[key] : {}) };
  if (variant === "incomplete") delete fields.body;
  if (variant === "ambiguous") delete fields.to;
  if (variant === "unnamed") delete fields.pull;
  if (variant === "unreadable") fields.product = "crew-socks";
  const state = fill(open, variant === "loading" ? {} : fields, variant === "ambiguous", variant === "loading");
  if (params.get("mode") !== "record" && variant !== "error" && variant !== "uncertain") return state;
  const running = reduce(state, { type: "confirmed" }, config);
  if (variant === "uncertain") return reduce(running, { type: "ran", answer: uncertainRun }, config);
  if (variant === "error") return reduce(running, { type: "ran", answer: { ok: false, error: "The connection expired. Sign in and try again." } }, config);
  return reduce(running, { type: "ran", answer: { ok: true, result: null } }, config);
}
