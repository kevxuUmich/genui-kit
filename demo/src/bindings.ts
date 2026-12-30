import type { Account, JsonObject } from "@kevinxu-cmd/genui-kit";
import type { AllowanceStore, Bindings, Classifier, Generator, Identity, Writer } from "@kevinxu-cmd/genui-kit/server";
import { calendarContext } from "./data/calendars";
import { channelContext } from "./data/messages";
import { boardContext } from "./data/board";
import { purchaseContext, storeEffects } from "./data/products";
import { reviewContext, submitReview } from "./data/pulls";
import { timeOffContext } from "./data/time-off";
import config from "./genui.config";
import { lookups } from "./lookups";

type DemoOptions = {
  identify: (request: Request) => Identity | null;
  origins: Bindings["origins"];
  classify?: Classifier;
  write?: Writer;
  generate?: Generator;
  allowances?: AllowanceStore;
};

const MAX_TEXT = 300;
export const ACCOUNT: Account = { id: "you", label: "you@company.example" };
export const accountFor = (action: string) => ["calculate", "send_money", "trade_stocks", "buy_product"].includes(action) ? null : ACCOUNT;

const wouldRun = (action: string, tool: string) => (fields: JsonObject) => Promise.resolve({ sent: false, action, tool, arguments: fields });

const run = Object.fromEntries(Object.entries(config.actions).map(([action, spec]) => [action, wouldRun(action, spec.tool)]));

export function demoBindings({ identify, origins, classify, write, generate, allowances }: DemoOptions): Bindings {
  return {
    identify,
    origins,
    maxText: MAX_TEXT,
    lookup: lookups,
    context: {
      post_message: (query, ctx) => Promise.resolve(channelContext(query, ctx.now)),
      create_event: (query) => Promise.resolve(calendarContext(query)),
      request_time_off: (query, ctx) => Promise.resolve(timeOffContext(query, ctx.now, ctx.timeZone)),
      buy_product: (query, ctx) => Promise.resolve(purchaseContext(query, ctx.now, ctx.timeZone)),
      create_issue: (query) => Promise.resolve(boardContext(query)),
      review_pull_request: (query) => Promise.resolve(reviewContext(query)),
    },
    run: { ...run, review_pull_request: (fields) => Promise.resolve(submitReview(fields)) },
    effects: { buy_product: (fields, ctx) => Promise.resolve(storeEffects(fields, ctx.now, ctx.timeZone)) },
    undo: { create_event: () => Promise.resolve() },
    record: () => Promise.resolve(),
    account: (action) => Promise.resolve(accountFor(action)),
    ...(classify ? { classify } : {}),
    ...(write ? { write } : {}),
    ...(generate ? { generate } : {}),
    ...(allowances ? { allowances } : {}),
  };
}
