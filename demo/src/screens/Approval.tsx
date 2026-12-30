import { uncertainRun, type AllowanceDraft, type JsonObject, type Reason, type RunAnswer } from "@kevinxu-cmd/genui-kit";
import { runFailure, usePreview, type Preview, type Transport } from "@kevinxu-cmd/genui-kit/react";
import { useId, useRef, useState, type MouseEvent, type ReactElement, type TransitionEvent } from "react";
import { flushSync } from "react-dom";
import config from "../genui.config";
import { lookAlikes } from "../look-alikes";
import { FrameHeading } from "./CardFrame";
import { changedText, doneTitle, titleOf } from "./feed-items";
import { defined, toolOf } from "./fields";
import { LimitForm } from "./LimitForm";
import { offerText, reasonText, spendText } from "./limits";
import type { Entry } from "./Record";
import type { Waiting } from "./use-agent";

export type How = "keyboard" | "pointer" | null;
export type Decided = { entry: Entry; how: How; fields?: JsonObject; limit?: AllowanceDraft | null };
type Props = { item: Waiting; transport: Transport; onDone: (decided: Decided) => void; onGone: () => void };
type Run = ReturnType<typeof useRun>;

const howOf = (event: MouseEvent<HTMLButtonElement>): How => (!event.isTrusted ? null : event.detail === 0 ? "keyboard" : "pointer");

function useRun({ item, transport, onDone }: Props, { props: { fields }, changes }: Preview<JsonObject>, reasons: Reason[]) {
  const [busy, setBusy] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const [failure, setFailure] = useState<Extract<RunAnswer, { ok: false }> | null>(null);
  const uncertain = failure?.mayHaveRun === true;
  const confirm = async (how: How, limit: AllowanceDraft | null) => {
    setBusy(true);
    const check = uncertain ? { checkOnly: true as const } : {};
    const request = { action: item.action, fields, key, text: item.heading, ...check };
    const answer = await transport.run(request, { signal: new AbortController().signal, messageId: key, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }).catch(runFailure);
    if (answer.ok) {
      const did = lookAlikes[toolOf(item.action)]?.confirm ? "sent" : "approved";
      const detail = changedText(changes, ` and ${did} it`) ?? `You ${did} this.`;
      onDone({ entry: { kind: "ran", action: item.action, title: doneTitle(titleOf(item, fields)), detail, amount: spendText(reasons) }, how, fields, limit });
      return;
    }
    setBusy(false);
    setFailure(uncertain && answer.mayHaveRun !== false ? uncertainRun : answer);
  };
  return { busy, uncertain, frozen: busy || uncertain, failure, confirm };
}

type ChoicesProps = { offer: AllowanceDraft | null; run: Run; incomplete: boolean; label: string; onAsk: (how: How) => void };

function Choices({ offer, run, incomplete, label, onAsk }: ChoicesProps): ReactElement {
  const [limiting, limit] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const { busy, uncertain, frozen, confirm } = run;
  const blocked = busy || (incomplete && !uncertain);
  if (limiting && offer) {
    const cancel = () => {
      flushSync(() => { limit(false); });
      opener.current?.focus();
    };
    return <LimitForm offer={offer} first={first} frozen={frozen} blocked={blocked} confirm={uncertain ? "Check status" : "Confirm and allow"} onCancel={cancel} onConfirm={(draft, event) => { void confirm(howOf(event), draft); }} />;
  }
  const open = () => {
    flushSync(() => { limit(true); });
    first.current?.focus();
  };
  return (
    <>
      {offer ? <button ref={opener} type="button" className="btn offer" data-kind="outline" disabled={frozen} onClick={open}>{offerText(offer)}</button> : null}
      <button type="button" className="btn" data-kind="outline" disabled={frozen} onClick={(event) => { onAsk(howOf(event)); }}>Ask agent</button>
      <button type="button" className="btn" data-kind="primary" disabled={blocked} onClick={(event) => { void confirm(howOf(event), null); }}>{uncertain ? "Check status" : label}</button>
    </>
  );
}

export function ApprovalCard(props: Props): ReactElement {
  const { item, transport, onDone, onGone } = props;
  const going = item.leaving === true;
  const titleId = useId();
  const preview = usePreview(item.tool, item.args, { config, transport, action: item.action, ...(item.reasons && { reasons: item.reasons }) });
  const reasons = preview.reasons.length > 0 ? preview.reasons : item.reasons ?? [];
  const run = useRun(props, preview, reasons);
  const lookAlike = lookAlikes[toolOf(item.action)];
  const [said, setSaid] = useState("");
  const changed = changedText(preview.changes);
  const { fields, context, mode } = preview.props;
  const confirming = lookAlike?.confirm?.(fields, context);
  const set = (patch: Partial<JsonObject>) => {
    if (run.frozen) return;
    const sentence = lookAlike?.describe(defined(patch), fields, context) ?? "";
    if (sentence) setSaid(sentence);
    preview.props.set(patch);
  };
  const ask = (how: How) => {
    const detail = changedText(preview.changes, " and sent it back to the agent") ?? "Sent back to the agent.";
    onDone({ entry: { kind: "sent", action: item.action, title: titleOf(item, fields), detail }, how });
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
            {lookAlike ? <lookAlike.Card {...preview.props} mode={run.frozen ? "record" : mode} set={set} size="card" /> : null}
          </div>
          {changed ? <p className="frame-note">{changed}</p> : null}
          {run.failure ? <p className="frame-note frame-error" role="alert">{run.failure.error}</p> : null}
          <div className="frame-foot">
            <p>{item.was ? <>Was {item.was}. </> : null}{reasonText(item.action, reasons)}</p>
            <Choices offer={item.was === null ? preview.offer : null} run={run} label={confirming?.label ?? "Confirm"} incomplete={confirming?.ready === false || reasons.some(({ kind }) => kind === "incomplete")} onAsk={ask} />
          </div>
          <p className="sr" aria-live="polite">{said}</p>
        </div>
      </div>
    </article>
  );
}
