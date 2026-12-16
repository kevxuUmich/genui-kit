import type { ReactElement } from "react";

const PATHS: Record<string, ReactElement> = {
  send_email: <><rect x="2.75" y="4.25" width="14.5" height="11.5" rx="2" /><path d="m3.5 5.75 6.5 4.75 6.5-4.75" /></>,
  post_message: <path d="M7.75 3.25 6.25 16.75M13.75 3.25l-1.5 13.5M3.75 7.25h13M3.25 12.75h13" />,
  create_event: <><rect x="3" y="4.5" width="14" height="12.5" rx="2" /><path d="M3 8.5h14M7 2.75v3.5M13 2.75v3.5" /></>,
  request_time_off: <><circle cx="10" cy="10" r="3.25" /><path d="M10 2.75v1.5M10 15.75v1.5M2.75 10h1.5M15.75 10h1.5M4.9 4.9l1.05 1.05M14.05 14.05l1.05 1.05M4.9 15.1l1.05-1.05M14.05 5.95l1.05-1.05" /></>,
  create_issue: <><circle cx="10" cy="10" r="6.75" /><circle cx="10" cy="10" r="1.5" fill="currentColor" stroke="none" /></>,
};

export function ActionIcon({ action }: { action: string }): ReactElement {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      {PATHS[action] ?? <rect x="3.5" y="3.5" width="13" height="13" rx="3" />}
    </svg>
  );
}
