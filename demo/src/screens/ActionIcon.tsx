import type { ReactElement } from "react";
import calendar from "./calendar.svg";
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
  create_issue: (
    <svg width="16" height="16" viewBox="0 0 100 100" fill="light-dark(#222326, #fff)" aria-hidden="true">
      <path d="M1.22541 61.5228c-.2225-.9485.90748-1.5459 1.59638-.857L39.3342 97.1782c.6889.6889.0915 1.8189-.857 1.5964C20.0515 94.4522 5.54779 79.9485 1.22541 61.5228ZM.00189135 46.8891c-.01764375.2833.08887215.5599.28957165.7606L52.3503 99.7085c.2007.2007.4773.3075.7606.2896 2.3692-.1476 4.6938-.46 6.9624-.9259.7645-.157 1.0301-1.0963.4782-1.6481L2.57595 39.4485c-.55186-.5519-1.49117-.2863-1.648174.4782-.465915 2.2686-.77832 4.5932-.92588465 6.9624ZM4.21093 29.7054c-.16649.3738-.08169.8106.20765 1.1l64.77602 64.776c.2894.2894.7262.3742 1.1.2077 1.7861-.7956 3.5171-1.6927 5.1855-2.684.5521-.328.6373-1.0867.1832-1.5407L8.43566 24.3367c-.45409-.4541-1.21271-.3689-1.54074.1832-.99132 1.6684-1.88843 3.3994-2.68399 5.1855ZM12.6587 18.074c-.3701-.3701-.393-.9637-.0443-1.3541C21.7795 6.45931 35.1114 0 49.9519 0 77.5927 0 100 22.4073 100 50.0481c0 14.8405-6.4593 28.1724-16.7199 37.3375-.3903.3487-.984.3258-1.3542-.0443L12.6587 18.074Z" />
    </svg>
  ),
} satisfies Record<Example["action"], ReactElement>));

export function ActionIcon({ action }: { action: string }): ReactElement {
  return logos.get(action) ?? (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="3.5" y="3.5" width="13" height="13" rx="3" />
    </svg>
  );
}
