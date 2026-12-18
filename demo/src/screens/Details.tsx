import { AgentMark } from "./AgentMark";
import { useState, type ReactElement } from "react";
import { ACCOUNT } from "../bindings";
import { reviewFiles } from "../data/files";
import { channels } from "../data/channels";
import { ActionIcon } from "./ActionIcon";
import { labelOf } from "./fields";
import { EXAMPLES } from "./phrases";
import { SymbolIcon } from "./Symbol";

export function ToolStack(): ReactElement {
  return (
    <span className="tools" aria-hidden="true">
      {EXAMPLES.map(({ action }) => <span key={action} data-tool={action}><ActionIcon action={action} /></span>)}
    </span>
  );
}

function Connection({ name, value }: { name: string; value: string }): ReactElement {
  const [status, setStatus] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    } catch {
      setStatus("Copy failed");
    }
  };
  return (
    <div className="tool-row">
      <span>{name}</span>{value}
      <button type="button" className="icon-btn" aria-label={`Copy ${name}`} onClick={() => { void copy(); }} onBlur={() => { setStatus(""); }}>
        {status === "Copied" ? <SymbolIcon name="done" /> : <SymbolIcon name="copy" />}
        <span className="sr" role="status">{status}</span>
      </button>
    </div>
  );
}

export function AgentSide({ count }: { count: number }): ReactElement {
  return (
    <aside className="side" aria-label="Agent details">
      <div className="agent-id">
        <AgentMark />
        <div><h3>Pip</h3><ToolStack /></div>
        <div><strong>{count}</strong> {count === 1 ? "task" : "tasks"} done</div>
      </div>
      <div className="activity" aria-hidden="true">
        {Array.from({ length: 147 }, (_, i) => <i key={i} data-active={i === 146 && count > 0 ? "" : undefined} />)}
      </div>
      <details open>
        <summary>Connections</summary>
        <Connection name="Email" value={ACCOUNT.label} />
        {channels[0] ? <Connection name="Team chat" value={channels[0].label} /> : null}
      </details>
      <details open>
        <summary>Available tools</summary>
        {EXAMPLES.map(({ action, tool }) => (
          <div className="tool-row" key={action}>
            <span>{tool}</span><span data-tool={action}><ActionIcon action={action} /></span>{labelOf(action)}
          </div>
        ))}
      </details>
    </aside>
  );
}

export function Session({ actions }: { actions: string[] }): ReactElement {
  return (
    <div className="session">
      <h3>Used in this session</h3>
      <div className="tool-row"><SymbolIcon name="files" />Files <small>{reviewFiles.length}</small></div>
      {Array.from(new Set(actions), (action) => (
        <div key={action} className="tool-row">
          <ActionIcon action={action} />{labelOf(action)}
          <small>× {actions.filter((item) => item === action).length}</small>
        </div>
      ))}
    </div>
  );
}
