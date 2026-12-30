import { isJsonObject, type JsonObject } from "@kevinxu-cmd/genui-kit";
import { FieldPreview, type CardView, type Composer, type OpenPick } from "@kevinxu-cmd/genui-kit/react";
import { useId, useState, type ReactElement } from "react";
import { initials } from "../../cards/mail/logic";
import { lookAlikes } from "../look-alikes";
import { ActionIcon } from "./ActionIcon";
import { receipts, UndoButton } from "./Record";
import { ACTIONS, defined, fieldLabel, labelOf, schemaOf, shown, toolOf } from "./fields";
import "./card-frame.css";

export type FrameComposer = Pick<Composer, "pick" | "act" | "review" | "undo" | "confirm" | "sendToAgent" | "dismiss" | "force">;
type FrameProps = { view: CardView; composer: FrameComposer; size: "card" | "panel"; quiet?: boolean; info?: ReactElement | null };

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/u.test(navigator.userAgent) ? "⌘" : "Ctrl";
const confirmations = new Map([["send_money", "Simulate payment"], ["trade_stocks", "Simulate order"], ["buy_product", "Simulate order"], ["calculate", "Save result"]]);

function resultOf({ result, undo }: CardView): string {
  if (undo === "undone") return "Undone.";
  if (!isJsonObject(result) || result.sent !== false) return "Done.";
  const receipt = typeof result.action === "string" ? receipts.get(result.action) : undefined;
  return receipt ?? "Nothing was sent, because no app stands behind this page.";
}

export function CardFrame({ view, composer, size, info, quiet = false }: FrameProps): ReactElement {
  const lookAlike = lookAlikes[toolOf(view.action)];
  const [said, setSaid] = useState("");
  const set = (patch: Partial<JsonObject>) => {
    const sentence = lookAlike?.describe(defined(patch), view.props.fields, view.props.context) ?? "";
    if (sentence) setSaid(sentence);
    view.props.set(patch);
  };
  const open = view.stage === "open" || view.stage === "failed";
  const missing = view.missing.filter((field) => !view.picks.some((pick) => pick.field === field));
  const Frame = size === "card" ? "section" : "div";
  return (
    <Frame className="frame" data-size={size} role={size === "card" ? undefined : "group"} aria-label={view.label}>
      <FrameHeading info={info} action={view.action} title={view.label} filling={view.filling} account={view.account?.label} />
      <div className="frame-content" key={view.action} data-filling={view.filling ? "" : undefined}>
        <div className="frame-body" onFocusCapture={({ target }) => {
          if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) target.dataset.touched = "";
        }}>
          {lookAlike ? (
            <lookAlike.Card {...view.props} set={set} size={size} />
          ) : (
            <FieldPreview toolName={view.label} schema={schemaOf(view.action)} args={shown(view.props.fields)} className="frame-preview" classNames={{ name: "frame-hidden", rows: "frame-rows", row: "frame-row", label: "frame-label", value: "frame-value" }} />
          )}
        </div>
        {size === "card" ? <Offer view={view} composer={composer} /> : null}
        {view.picks.map((pick) => <PickGroup key={JSON.stringify([pick.field, pick.query])} action={view.action} pick={pick} composer={composer} />)}
        {size === "card" && open && missing.length > 0 ? <p className="frame-note">Still to fill: {missing.map((field) => fieldLabel(view.action, field)).join(", ")}</p> : null}
        {view.error ? <p className="frame-note frame-error" role="alert">{view.error}</p> : null}
        {size === "card" && view.stage === "done" && view.undo !== "undone" ? <p className="frame-note">{resultOf(view)}</p> : null}
        {size === "card" && view.undo === "failed" ? <p className="frame-note frame-error" role="alert">The undo may not have finished. Check before you try again.</p> : null}
      </div>
      {size === "card" ? <Actions view={view} composer={composer} open={open} /> : null}
      <p className="sr" aria-live="polite">{quiet ? "" : view.stage === "done" ? resultOf(view) : said}</p>
    </Frame>
  );
}

type HeadingProps = { action: string; title: string; id?: string; filling?: boolean; account: string | undefined; tool?: string; info?: ReactElement | null | undefined };

export function FrameHeading({ action, title, id, filling, account, tool, info }: HeadingProps): ReactElement {
  const Title = id ? "h4" : "span";
  return (
    <header className="frame-head">
      <span className="frame-icon" data-tool={action} title={tool ?? toolOf(action)} aria-hidden="true"><ActionIcon action={action} /></span>
      <div className="frame-name">
        <Title className="frame-title" id={id}>{title}</Title>
        {info}
      </div>
      {filling ? <span className="frame-filling">Filling</span> : null}
      {tool ? <span className="sr">{tool}</span> : null}
      {account ? <span className="frame-account">as {account}</span> : null}
    </header>
  );
}

function Offer({ view, composer }: { view: CardView; composer: FrameComposer }): ReactElement | null {
  const { offer } = view;
  if (offer === null || view.errorCode === "may_have_run") return null;
  return (
    <div className="frame-pick" role="group" aria-label="Or">
      <p className="frame-ask" aria-hidden="true">Or</p>
      <div className="frame-chips">
        <button type="button" className="frame-chip" onClick={() => { composer.force(offer); }}>{labelOf(offer)}</button>
      </div>
    </div>
  );
}

function PickGroup({ action, pick, composer }: { action: string; pick: OpenPick; composer: FrameComposer }): ReactElement {
  const id = useId();
  const field = ACTIONS[action]?.fields[pick.field];
  const contact = field?.kind === "entity" && field.lookup === "contact";
  return (
    <div className="frame-pick" role="group" aria-labelledby={id}>
      <p className="frame-ask" id={id}>{fieldLabel(action, pick.field)}: which “{pick.query}”?</p>
      <div className="frame-chips">
        {pick.candidates.map((candidate) => (
          <button key={candidate.id} type="button" className="frame-chip frame-option" onClick={() => { composer.pick(pick.field, candidate, pick.query); }}>
            {contact ? <span className="frame-avatar" data-portrait={candidate.label} aria-hidden="true">{initials(candidate.label)}</span> : null}
            <span>{candidate.label} <small>{candidate.detail}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Actions({ view, composer, open }: { view: CardView; composer: FrameComposer; open: boolean }): ReactElement {
  const uncertain = view.errorCode === "may_have_run";
  const confirming = lookAlikes[toolOf(view.action)]?.confirm?.(view.props.fields, view.props.context);
  const confirmation = confirming?.label ?? confirmations.get(view.action) ?? view.label;
  return (
    <div className="frame-foot">
      {view.stage === "running" ? null : (
        <button type="button" className="btn" data-kind="ghost" onClick={composer.dismiss}>Dismiss <kbd aria-hidden="true">Esc</kbd></button>
      )}
      {view.stage === "done" || uncertain || view.stage === "running" ? null : (
        <button type="button" className="btn" data-kind="outline" onClick={composer.sendToAgent}>Send to agent <kbd aria-hidden="true">{MOD} ⏎</kbd></button>
      )}
      {view.stage === "shown" ? (
        <button type="button" className="btn" data-kind="primary" onClick={view.runsAlone ? composer.act : composer.review}>{view.runsAlone ? confirmation : "Review"} <kbd aria-hidden="true">⏎</kbd></button>
      ) : null}
      {view.stage === "done" ? <UndoButton state={view.undo} what={view.label} onUndo={composer.undo} /> : null}
      {open ? (
        <button type="button" className="btn" data-kind="primary" disabled={!view.canConfirm || confirming?.ready === false} onClick={composer.confirm}>{uncertain ? "Check status" : confirmation} <kbd aria-hidden="true">⏎</kbd></button>
      ) : null}
    </div>
  );
}
