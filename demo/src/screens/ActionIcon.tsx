import type { ReactElement } from "react";
import calendar from "./calendar.svg";
import linear from "./linear.svg";
import mail from "./mail.svg";
import type { Example } from "./phrases";
import teamChat from "./team-chat.svg";
import timeOff from "./time-off.svg";

function image(src: string): ReactElement {
  return <img src={src} alt="" width={16} height={16} draggable={false} />;
}

const logos = new Map<string, ReactElement>(Object.entries({
  calculate: (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1" width="14" height="16" rx="3" fill="#42454b" />
      <rect x="3" y="2" width="10" height="3" fill="white" rx="1" />
      <path stroke="white" strokeWidth="2" strokeDasharray="2 1.5" d="M3 8h6M3 12h6" />
      <rect x="10" y="7" width="3" height="6" rx="1" fill="#ffac38" />
    </svg>
  ),
  send_money: (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect width="16" height="16" rx="4" fill="#008cff" />
      <path fill="white" d="M9.6 3.4 13 2.8c1.1 2.5-.2 6.1-3.9 10.3H5.4L3 4l3.6-.5 1.3 6.4c1.5-2.3 2.3-4.5 1.7-6.5Z" />
    </svg>
  ),
  trade_stocks: (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect width="16" height="16" rx="4" fill="#b4f700" />
      <path fill="#141912" d="M2.6 13.8 5 8.6l3-1.5-2.6.5 1.4-2.4L12 2l1.4 1.3-.8 3.1-2.2.5 1.9.3-1 2.7-4.9 1.4 4.3-6.2-5.3 6.6-1.7 2.1Z" />
    </svg>
  ),
  send_email: image(mail),
  post_message: image(teamChat),
  create_event: image(calendar),
  request_time_off: image(timeOff),
  create_issue: image(linear),
} satisfies Record<Example["action"], ReactElement>));

export function ActionIcon({ action }: { action: string }): ReactElement {
  return logos.get(action) ?? (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="3.5" y="3.5" width="13" height="13" rx="3" />
    </svg>
  );
}
