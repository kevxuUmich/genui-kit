import type { FieldsOf, JsonObject, JsonValue } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import type { EventFields } from "../cards/event/logic";
import type { MailFields } from "../cards/mail/logic";
import type { CalculatorFields } from "../cards/calculator/logic";
import type { PaymentFields } from "../cards/venmo/logic";
import type { TradeFields } from "../cards/robinhood/logic";
import type { PurchaseFields } from "../cards/amazon/logic";
import type { MessageFields } from "../cards/message/logic";
import type { IssueFields } from "../cards/issue/logic";
import type { TimeOffFields } from "../cards/time-off/logic";
import type { ReviewFields } from "../cards/pull-request/logic";
import config from "../src/genui.config";
import { scenario } from "../src/harness/scenarios";
import { cards as visualCards, examples, nameOf } from "../visual/cases";

type Fixture = { fields: JsonObject; context: JsonValue | undefined };
type Actions = typeof config.actions;
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Settled<T> = { [K in keyof T]-?: Exclude<T[K], null | undefined> };
type Fits<Card, Action extends Actions[keyof Actions]> = Same<Settled<Card>, Settled<FieldsOf<Action>>>;

const fits: Record<string, true> = {
  calculator: true satisfies Fits<CalculatorFields, Actions["calculate"]>,
  venmo: true satisfies Fits<PaymentFields, Actions["send_money"]>,
  robinhood: true satisfies Fits<TradeFields, Actions["trade_stocks"]>,
  amazon: true satisfies Fits<PurchaseFields, Actions["buy_product"]>,
  mail: true satisfies Fits<MailFields, Actions["send_email"]>,
  message: true satisfies Fits<MessageFields, Actions["post_message"]>,
  event: true satisfies Fits<EventFields, Actions["create_event"]>,
  "time-off": true satisfies Fits<TimeOffFields, Actions["request_time_off"]>,
  issue: true satisfies Fits<IssueFields, Actions["create_issue"]>,
  "pull-request": true satisfies Fits<ReviewFields, Actions["review_pull_request"]>,
};

const cards = import.meta.glob("../cards/*/Card.tsx");
const fixtures = import.meta.glob<Fixture>("../cards/*/fixture.ts", { eager: true, import: "fixture" });
const cardFolders = () => Object.keys(cards).map((path) => path.split("/")[2] ?? path);
const fixtureOf = (kind: string) => fixtures[`../cards/${kind}/fixture.ts`];

test("every action and card has a matching visual and accessibility fixture", () => {
  expect(cardFolders().sort()).toEqual(visualCards.toSorted());
  const actions = visualCards.map((card) => scenario(new URLSearchParams({ card })).card?.action);
  expect(actions.sort()).toEqual(Object.keys(config.actions).sort());
  expect(new Set(examples.map(nameOf)).size).toBe(examples.length);
});

test.each(cardFolders())("%s: its fixture round-trips through JSON", (kind) => {
  expect(fixtureOf(kind)).toBeDefined();
  expect(JSON.parse(JSON.stringify(fixtureOf(kind))) as unknown).toEqual(fixtureOf(kind));
});

test.each(cardFolders())("%s: its fields type fits its action's FieldsOf", (kind) => {
  expect(fits[kind]).toBe(true);
});
