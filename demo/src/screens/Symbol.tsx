import type { ReactElement } from "react";
import symbols from "./symbols.svg?no-inline";

export const icons = ["microphone", "stop", "search", "files", "sidebar", "plus", "decisions", "done", "chat", "moon", "sun", "profile", "close", "more", "copy", "info"] as const;

export function SymbolIcon({ name }: { name: typeof icons[number] }): ReactElement {
  return <svg className="i" viewBox="0 0 20 20" aria-hidden="true"><use href={`${symbols}#${name}`} /></svg>;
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
