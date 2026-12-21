import type { ReactElement } from "react";

const icons = {
  search: <><circle cx="8.5" cy="8.5" r="6.5" /><path d="m13 13 5 5" /></>,
  files: <><path d="M2 5a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z" /><path d="M2 8h16" /></>,
  sidebar: <><rect x="2" y="3" width="16" height="14" rx="2.5" /><path d="M8 3v14" /></>,
  plus: <path d="M3 10h14M10 3v14" />,
  decisions: <><path d="M2 12 5 4h10l3 8v4H2z" /><path d="M2 12h5l1 1.5h4l1-1.5h5" /></>,
  done: <><circle cx="10" cy="10" r="7.5" /><path d="m6 10 3 3 5-6" /></>,
  chat: <path d="M3 17.5 4 14a7.6 7.6 0 1 1 3 2.6Z" />,
  settings: <><path d="M2 6h3m4 0h9M2 14h9m4 0h3" /><circle cx="7" cy="6" r="2" /><circle cx="13" cy="14" r="2" /></>,
  profile: <><circle cx="10" cy="6" r="3.2" /><path d="M3.5 17a6.5 5.5 0 0 1 13 0" /></>,
  close: <path d="m5 5 10 10m0-10L5 15" />,
  more: <path d="M10 3v.4m0 6.4v.4m0 6.4v.4" strokeWidth="2.5" />,
  copy: <><rect x="7" y="7" width="10" height="11" rx="2" /><path d="M12 6V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></>,
  info: <><circle cx="10" cy="10" r="8" /><path d="M10 9v5M10 6v.1" /></>,
};

export function SymbolIcon({ name }: { name: keyof typeof icons }): ReactElement {
  return <svg className="i" viewBox="0 0 20 20" aria-hidden="true">{icons[name]}</svg>;
}

export function Mark(): ReactElement {
  return (
    <svg className="brand-mark" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="2" y="2" width="9" height="9" rx="1.5" />
      <circle cx="18" cy="6.5" r="5" />
      <path d="M6 12 12 22.5H0Z" />
      <path d="M13 23v-3a7 7 0 0 1 7-7h3v3a7 7 0 0 1-7 7Z" />
    </svg>
  );
}
