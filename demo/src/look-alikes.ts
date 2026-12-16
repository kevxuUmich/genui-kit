import type { JsonObject, JsonValue } from "genui-kit";
import type { LookAlikeProps } from "genui-kit/react";
import type { ComponentType } from "react";
import { Card as Event } from "../cards/event/Card";
import { describe as describeEvent } from "../cards/event/logic";
import { Card as Issue } from "../cards/issue/Card";
import { describe as describeIssue } from "../cards/issue/logic";
import { Card as Mail } from "../cards/mail/Card";
import { describe as describeMail } from "../cards/mail/logic";
import { Card as Message } from "../cards/message/Card";
import { describe as describeMessage } from "../cards/message/logic";
import { Card as TimeOff } from "../cards/time-off/Card";
import { describe as describeTimeOff } from "../cards/time-off/logic";

export type Describe = (patch: JsonObject, fields: JsonObject, context?: JsonValue) => string;
export type LookAlike = { Card: ComponentType<LookAlikeProps>; describe: Describe };

export function lookAlike<F extends JsonObject, C extends JsonValue>(Card: ComponentType<LookAlikeProps<F, C>>, describe: Describe): LookAlike {
  return { Card: Card as unknown as ComponentType<LookAlikeProps>, describe };
}

export const lookAlikes: Record<string, LookAlike> = {
  mail_send: lookAlike(Mail, describeMail),
  chat_post_message: lookAlike(Message, describeMessage),
  calendar_create_event: lookAlike(Event, describeEvent),
  hr_request_time_off: lookAlike(TimeOff, describeTimeOff),
  tracker_create_issue: lookAlike(Issue, describeIssue),
};
