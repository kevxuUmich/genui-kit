import { AgentMark } from "./AgentMark";
import type { ReactElement, RefObject } from "react";
import { useScenes } from "../scenes/use-scene";
import { ActionIcon } from "./ActionIcon";
import { labelOf } from "./fields";
import { EXAMPLES, type Pickable } from "./phrases";
import { Avatar } from "./Settings";
import { Suggestions } from "./Suggestions";
import { Mark, SymbolIcon } from "./Symbol";
import type { Profile } from "./use-workspace";

const destinations = [
  { href: "#home", label: "Pip", icon: "home" },
  { href: "#decisions", label: "Needs a decision", icon: "decisions" },
  { href: "#done", label: "Done today", icon: "done" },
] as const;

type Props = Pick<Profile, "profile" | "dark" | "setTheme"> & {
  current: string;
  onPick: (example: Pickable) => void;
  onSettings: () => void;
  onCollapse: () => void;
  drawer?: RefObject<HTMLDialogElement | null>;
};

export function Sidebar({ current, profile, dark, setTheme, onPick, onSettings, onCollapse, drawer }: Props): ReactElement {
  const { active, stopped } = useScenes();
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  const view = current === "#chat" ? "chat" : "home";
  const close = () => { drawer?.current?.close(); };
  const settings = () => { close(); onSettings(); };
  const pick = (example: Pickable) => { close(); onPick(example); };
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
            <button type="button" key={example.action} title={example.text} onClick={() => { pick(example); }}
              aria-current={!stopped[view] && active[view] === example.action ? "step" : undefined}>
              <ActionIcon action={example.action} />{labelOf(example.action)}
              {["send_money", "trade_stocks", "buy_product", "review_pull_request"].includes(example.action) ? <small>{example.tool}</small> : null}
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
      <a className="rail-docs" href="https://genuikit.dev" target="_blank" rel="noreferrer">
        <SymbolIcon name="files" />Docs<small aria-hidden="true">↗</small>
      </a>
      <div className="rail-bottom">
        <button type="button" className="account" onClick={settings} aria-haspopup="dialog">
          <Avatar name={profile} /><span>{profile || "Guest"}</span>
          <small>{profile ? "Demo" : "Sign in"}</small>
          <span className="sr">Settings</span>
        </button>
        <button type="button" className="icon-btn" aria-label={label} title={label} onClick={() => { setTheme(dark ? "Light" : "Dark"); }}>
          <SymbolIcon name={dark ? "sun" : "moon"} />
        </button>
      </div>
    </div>
  );
}
