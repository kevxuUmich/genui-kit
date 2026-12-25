import type { AllowanceDraft, JsonObject } from "@kevinxu-cmd/genui-kit";
import type { Transport } from "@kevinxu-cmd/genui-kit/react";
import { useId, useRef, useState, type ReactElement } from "react";
import { Agenda } from "./Agenda";
import { ActionIcon } from "./ActionIcon";
import { ApprovalCard, type Decided, type How } from "./Approval";
import type { Agent, Waiting } from "./use-agent";

type Props = { transport: Transport; agent: Agent; onAllow: (limit: AllowanceDraft, how: How) => void };

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Feed({ transport, agent, onAllow }: Props): ReactElement {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [moved, setMoved] = useState<JsonObject | null>(null);
  const { waiting, held } = agent;
  const pending = waiting.filter(({ leaving }) => !leaving);
  const decide = (item: Waiting, { entry, how, fields, limit }: Decided) => {
    if (fields && item.id === "move") setMoved(fields);
    agent.add(entry);
    if (still()) agent.drop(item.id);
    else agent.leave(item.id);
    if (limit) onAllow(limit, how);
    else if (how) heading.current?.focus({ preventScroll: true, focusVisible: how === "keyboard" });
  };
  return (
    <section id="decisions" className="feed" aria-labelledby={id}>
      <div className="brief">
        <div>
          <h3 id={id} ref={heading} className="feed-h" tabIndex={-1}>Needs a decision <span>{pending.length}</span></h3>
          {pending.length === 0 ? <p className="feed-none">Nothing needs a decision.</p> : null}
          {pending.map((item) => (
            <button type="button" key={item.id} className="task" onClick={() => { document.getElementById(item.id)?.focus(); }}>
              <span data-tool={item.action}><ActionIcon action={item.action} /></span>{item.heading}
            </button>
          ))}
        </div>
        <Agenda moved={moved} held={held} />
      </div>
      {waiting.map((item) => (
        <ApprovalCard key={item.id} item={item} transport={transport} onDone={(decided) => { decide(item, decided); }} onGone={() => { agent.drop(item.id); }} />
      ))}
    </section>
  );
}
