import type { ReactElement } from "react";
import amazon from "./amazon.svg";
import calculator from "./calculator.svg";
import calendar from "./calendar.svg";
import github from "./github.svg";
import linear from "./linear.svg";
import mail from "./mail.svg";
import type { Example } from "./phrases";
import robinhood from "./robinhood.svg";
import teamChat from "./team-chat.svg";
import timeOff from "./time-off.svg";
import venmo from "./venmo.svg";

const logos = new Map<string, string>(Object.entries({
  calculate: calculator,
  send_money: venmo,
  trade_stocks: robinhood,
  buy_product: amazon,
  send_email: mail,
  post_message: teamChat,
  create_event: calendar,
  request_time_off: timeOff,
  create_issue: linear,
  review_pull_request: github,
} satisfies Record<Example["action"], string>));

export function ActionIcon({ action }: { action: string }): ReactElement {
  const src = logos.get(action);
  if (src) return <img src={src} alt="" width={16} height={16} draggable={false} />;
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="3.5" y="3.5" width="13" height="13" rx="3" />
    </svg>
  );
}
