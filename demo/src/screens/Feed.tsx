import { uncertainRun, type JsonObject, type RunAnswer } from "@kevinxu-cmd/genui-kit";
import { runFailure, usePreview, type Transport } from "@kevinxu-cmd/genui-kit/react";
import { useId, useRef, useState, type MouseEvent, type ReactElement, type TransitionEvent } from "react";
import config from "../genui.config";
import { lookAlikes } from "../look-alikes";
import { Agenda, today, zone } from "./Agenda";
import { ActionIcon } from "./ActionIcon";
import { FrameHeading } from "./CardFrame";
import { approvals, changedText, titleOf, type Approval } from "./feed-items";
import { defined, toolOf } from "./fields";
import type { Entry } from "./Record";

type How = "keyboard" | "pointer" | null;
type Props = { transport: Transport; onDone: (entry: Entry) => void };
type CardProps = { item: Approval; transport: Transport; going: boolean; onDone: (entry: Entry, how: How, fields?: JsonObject) => void; onGone: () => void };

const ITEMS = approvals(today, zone);

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const howOf = (event: MouseEvent<HTMLButtonElement>): How => (!event.isTrusted ? null : event.detail === 0 ? "keyboard" : "pointer");

export function Feed({ transport, onDone }: Props): ReactElement {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [going, setGoing] = useState<string[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  const waiting = ITEMS.filter((item) => !gone.includes(item.id));
  const [moved, setMoved] = useState<JsonObject | null>(null);
  const pending = waiting.filter((item) => !going.includes(item.id));
  const leave = (item: Approval, entry: Entry, how: How) => {
    onDone(entry);
    if (how) heading.current?.focus({ preventScroll: true, focusVisible: how === "keyboard" });
    if (still()) setGone((list) => [...list, item.id]);
    else setGoing((list) => [...list, item.id]);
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
        <Agenda moved={moved} />
      </div>
      {waiting.map((item) => (
        <ApprovalCard
          key={item.id}
          item={item}
          transport={transport}
          going={going.includes(item.id)}
          onDone={(entry, how, fields) => {
            if (fields && item.id === "move") setMoved(fields);
            leave(item, entry, how);
          }}
          onGone={() => { setGone((list) => [...list, item.id]); }}
        />
      ))}
    </section>
  );
}

function ApprovalCard({ item, transport, going, onDone, onGone }: CardProps): ReactElement {
  const titleId = useId();
  const preview = usePreview(item.tool, item.args, { config, transport, action: item.action });
  const lookAlike = lookAlikes[toolOf(item.action)];
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const [failure, setFailure] = useState<Extract<RunAnswer, { ok: false }> | null>(null);
  const uncertain = failure?.mayHaveRun === true;
  const frozen = busy || uncertain;
  const changed = changedText(preview.changes);
  const { fields, context } = preview.props;
  const set = (patch: Partial<JsonObject>) => {
    if (frozen) return;
    const sentence = lookAlike?.describe(defined(patch), fields, context) ?? "";
    if (sentence) setSaid(sentence);
    preview.props.set(patch);
  };
  const confirm = async (how: How) => {
    setBusy(true);
    const check = uncertain ? { checkOnly: true as const } : {};
    const request = { action: item.action, fields, key, text: item.heading, ...check };
    const answer = await transport.run(request, { signal: new AbortController().signal, messageId: key, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }).catch(runFailure);
    if (answer.ok) {
      const meta = `${item.tool}${preview.account ? ` as ${preview.account.label}` : ""} · nothing was sent`;
      onDone({ kind: "ran", title: titleOf(item, fields), detail: changed, meta }, how, fields);
      return;
    }
    setBusy(false);
    setFailure(uncertain && answer.mayHaveRun !== false ? uncertainRun : answer);
  };
  const ask = (how: How) => {
    onDone({ kind: "sent", title: "Sent to the agent", detail: item.heading, meta: changed ?? "The card as the agent drafted it" }, how);
  };
  const ended = (event: TransitionEvent<HTMLElement>) => {
    if (event.target === event.currentTarget && event.propertyName === "grid-template-rows") onGone();
  };
  return (
    <article className="dc" id={item.id} tabIndex={-1} data-item={item.id} data-state={going ? "gone" : undefined} aria-labelledby={titleId} inert={going} onTransitionEnd={ended}>
      <div className="dc-c">
        <div className="frame">
          <FrameHeading id={titleId} action={item.action} title={titleOf(item, fields)} tool={item.tool} account={preview.account?.label} />
          <div className="frame-body">
            {lookAlike ? <lookAlike.Card {...preview.props} mode={frozen ? "record" : preview.props.mode} set={set} size="card" /> : null}
          </div>
          {changed ? <p className="frame-note">{changed}</p> : null}
          {failure ? <p className="frame-note frame-error" role="alert">{failure.error}</p> : null}
          <div className="frame-foot">
            {item.was || item.note ? <p>{item.was ? <>Was {item.was}. </> : null}{item.note}</p> : null}
            <button type="button" className="btn" data-kind="outline" disabled={frozen} onClick={(event) => { ask(howOf(event)); }}>Ask agent</button>
            <button type="button" className="btn" data-kind="primary" disabled={busy} onClick={(event) => { void confirm(howOf(event)); }}>{uncertain ? "Check status" : "Confirm"}</button>
          </div>
          <p className="sr" aria-live="polite">{said}</p>
        </div>
      </div>
    </article>
  );
}
