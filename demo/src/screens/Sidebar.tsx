import { AgentMark } from "./AgentMark";
import type { ReactElement, RefObject } from "react";
import { ActionIcon } from "./ActionIcon";
import { labelOf } from "./fields";
import { EXAMPLES, type Example } from "./phrases";
import { Avatar } from "./Settings";
import { Suggestions } from "./Suggestions";
import { Mark, SymbolIcon } from "./Symbol";
import type { Profile } from "./use-workspace";

const destinations = [
  { href: "#home", label: "Pip", icon: "home" },
  { href: "#decisions", label: "Needs a decision", icon: "decisions" },
  { href: "#done", label: "Done today", icon: "done" },
] as const;

type Props = {
  current: string;
  profile: Profile["profile"];
  onPick: (example: Example) => void;
  onSettings: () => void;
  onCollapse: () => void;
  drawer?: RefObject<HTMLDialogElement | null>;
};

export function Sidebar({ current, profile, onPick, onSettings, onCollapse, drawer }: Props): ReactElement {
  const close = () => { drawer?.current?.close(); };
  const settings = () => { close(); onSettings(); };
  const pick = (example: Example) => { close(); onPick(example); };
  return (
    <div className="rail">
      <div className="brand">
        <Mark />genui-kit
        <Suggestions search onPick={pick} />
        <button type="button" className="icon-btn" aria-label={drawer ? "Close navigation" : "Collapse sidebar"} onClick={drawer ? close : onCollapse}>
          <SymbolIcon name={drawer ? "close" : "sidebar"} />
        </button>
      </div>
      <nav aria-label="Sidebar">
        {destinations.map(({ href, label, icon }) => (
          <a key={href} href={href} aria-current={current === href ? "location" : undefined} onClick={close}>
            {icon === "home" ? <AgentMark /> : <SymbolIcon name={icon} />}{label}
          </a>
        ))}
        <details open>
          <summary>Quick actions</summary>
          {EXAMPLES.map((example) => (
            <button type="button" key={example.action} title={example.text} onClick={() => { pick(example); }}>
              <ActionIcon action={example.action} />{labelOf(example.action)}
            </button>
          ))}
        </details>
        <details open>
          <summary>Recents</summary>
          <a href="#chat" aria-current={current === "#chat" ? "location" : undefined} onClick={close}>
            <SymbolIcon name="chat" />Q3 review files
          </a>
        </details>
      </nav>
      <div className="rail-bottom">
        <button type="button" onClick={settings}><SymbolIcon name="settings" />Settings</button>
        <button type="button" className="account" onClick={settings} aria-haspopup="dialog">
          <Avatar name={profile} /><span>{profile || "Guest"}</span>
          <small>{profile ? "Demo" : "Sign in"}</small>
          <SymbolIcon name="more" />
        </button>
      </div>
    </div>
  );
}
