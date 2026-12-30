import type { JsonObject, JsonValue } from "@kevinxu-cmd/genui-kit";
import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import type { ComponentType } from "react";
import { Card as Calculator } from "../cards/calculator/Card";
import { describe as describeCalculator } from "../cards/calculator/logic";
import { Payment } from "./screens/Payment";
import { describe as describePayment } from "../cards/venmo/logic";
import { Card as Robinhood } from "../cards/robinhood/Card";
import { describe as describeTrade } from "../cards/robinhood/logic";
import { Card as Amazon } from "../cards/amazon/Card";
import { describe as describePurchase } from "../cards/amazon/logic";
import { Card as Event } from "../cards/event/Card";
import { describe as describeEvent } from "../cards/event/logic";
import { Card as Issue } from "../cards/issue/Card";
import { describe as describeIssue } from "../cards/issue/logic";
import { Mail } from "./screens/Mail";
import { describe as describeMail } from "../cards/mail/logic";
import { Message } from "./screens/Message";
import { describe as describeMessage } from "../cards/message/logic";
import { Card as TimeOff } from "../cards/time-off/Card";
import { describe as describeTimeOff } from "../cards/time-off/logic";
import { PullRequest } from "./screens/PullRequest";
import { confirm as confirmReview, describe as describeReview } from "../cards/pull-request/logic";

export type Describe = (patch: JsonObject, fields: JsonObject, context?: JsonValue) => string;
export type Confirm = (fields: JsonObject, context?: JsonValue) => { label: string; ready: boolean };
export type LookAlike = { Card: ComponentType<LookAlikeProps>; describe: Describe; confirm?: Confirm };

export function lookAlike<F extends JsonObject, C extends JsonValue>(Card: ComponentType<LookAlikeProps<F, C>>, describe: Describe): LookAlike {
  return { Card: Card as unknown as ComponentType<LookAlikeProps>, describe };
}

export const lookAlikes: Record<string, LookAlike> = {
  calculator_evaluate: lookAlike(Calculator, describeCalculator),
  venmo_pay: lookAlike(Payment, describePayment),
  robinhood_order: lookAlike(Robinhood, describeTrade),
  amazon_order: lookAlike(Amazon, describePurchase),
  mail_send: lookAlike(Mail, describeMail),
  chat_post_message: lookAlike(Message, describeMessage),
  calendar_create_event: lookAlike(Event, describeEvent),
  hr_request_time_off: lookAlike(TimeOff, describeTimeOff),
  tracker_create_issue: lookAlike(Issue, describeIssue),
  github_review_pull_request: { ...lookAlike(PullRequest, describeReview), confirm: confirmReview },
};
