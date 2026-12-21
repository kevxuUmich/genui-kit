import { AgentMark } from "./AgentMark";
import { useId, useState, type ReactElement } from "react";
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

const weeks = [
  "0012100", "0201321", "0032120", "0123020", "1020130", "0313210",
  "0124321", "0231420", "0011000", "0000020", "0210310", "0134220",
  "1323410", "0203210", "0130232", "0212040", "0022110", "0102131",
  "0342310", "0214321", "0320140", "0102010", "0234120", "1331241",
  "0124330", "0231420",
];
const activity = weeks.join("").split("").map(Number);

const activityDate = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const moves = new Map([["ArrowLeft", -7], ["ArrowRight", 7], ["ArrowUp", -1], ["ArrowDown", 1]]);

function Activity({ count }: { count: number }): ReactElement {
  const [selected, select] = useState<number | null>(null);
  const tip = useId();
  const date = new Date();
  const last = (weeks.length - 1) * 7 + date.getDay();
  const index = Math.min(selected ?? last, last);
  const days = [...activity.slice(0, last), count];
  const tasks = days[index];
  date.setDate(date.getDate() + index - last);
  const column = Math.floor(index / 7);
  const offset = 100 * column / (weeks.length - 1);
  return (
    <div className="activity" role="group" tabIndex={0} aria-label="Daily activity. Use arrow keys to explore dates."
      aria-describedby={selected === null ? undefined : tip}
      onFocus={() => { select((current) => current ?? last); }} onBlur={() => { select(null); }}
      onPointerLeave={() => { select(null); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") select(null);
        const move = moves.get(event.key);
        if (!move) return;
        event.preventDefault();
        select(Math.max(0, Math.min(last, index + move)));
      }}>
      {days.map((total, i) => (
        <i key={i} data-level={Math.min(4, total)} data-current={selected !== null && index === i ? "" : undefined}
          onPointerEnter={() => { select(i); }} />
      ))}
      {selected !== null ? (
        <span id={tip} role="tooltip" style={{ top: `calc(${String(index % 7)} * (100% + 2px) / 7 - 6px)`, left: `${String(offset)}%`, transform: `translate(-${String(offset)}%, -100%)` }}>
          {activityDate.format(date)} · {tasks} {tasks === 1 ? "task" : "tasks"} completed
        </span>
      ) : null}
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
      <Activity count={count} />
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
