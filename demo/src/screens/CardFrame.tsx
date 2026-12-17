import { isJsonObject, type JsonObject, type JsonValue } from "genui-kit";
import { FieldPreview, type CardView, type Composer, type OpenPick } from "genui-kit/react";
import { useId, useState, type ReactElement } from "react";
import { lookAlikes } from "../look-alikes";
import { ActionIcon } from "./ActionIcon";
import { defined, fieldLabel, labelOf, schemaOf, shown, toolOf } from "./fields";
import "./card-frame.css";

export type FrameComposer = Pick<Composer, "pick" | "review" | "confirm" | "sendToAgent" | "dismiss" | "force">;
type FrameProps = { view: CardView; composer: FrameComposer; size: "card" | "panel"; quiet?: boolean };

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/u.test(navigator.userAgent) ? "⌘" : "Ctrl";

const resultOf = (result: JsonValue | null): string =>
  isJsonObject(result) && result.sent === false ? "Nothing was sent, because no app stands behind this page." : "Done.";

export function CardFrame({ view, composer, size, quiet = false }: FrameProps): ReactElement {
  const lookAlike = lookAlikes[toolOf(view.action)];
  const [said, setSaid] = useState("");
  const set = (patch: Partial<JsonObject>) => {
    const sentence = lookAlike?.describe(defined(patch), view.props.fields, view.props.context) ?? "";
    if (sentence) setSaid(sentence);
    view.props.set(patch);
  };
  const open = view.stage === "open" || view.stage === "failed";
  const Frame = size === "card" ? "section" : "div";
  return (
    <Frame className="frame" data-size={size} role={size === "card" ? undefined : "group"} aria-label={view.label}>
      <header className="frame-head">
        <span className="frame-icon" aria-hidden="true"><ActionIcon action={view.action} /></span>
        <span className="frame-title">{view.label}</span>
        {view.filling ? <span className="frame-filling">Filling</span> : null}
        {view.account ? <span className="frame-account">as {view.account.label}</span> : null}
      </header>
      <div className="frame-body">
        {lookAlike ? (
          <lookAlike.Card {...view.props} set={set} size={size} />
        ) : (
          <FieldPreview toolName={view.label} schema={schemaOf(view.action)} args={shown(view.props.fields)} className="frame-preview" classNames={{ name: "frame-hidden", rows: "frame-rows", row: "frame-row", label: "frame-label", value: "frame-value" }} />
        )}
      </div>
      {size === "card" ? <Offer view={view} composer={composer} /> : null}
      {view.picks.map((pick) => <PickGroup key={JSON.stringify([pick.field, pick.query])} action={view.action} pick={pick} composer={composer} />)}
      {size === "card" && open && view.missing.length > 0 ? <p className="frame-note">Still to fill: {view.missing.map((field) => fieldLabel(view.action, field)).join(", ")}</p> : null}
      {view.error ? <p className="frame-note frame-error" role="alert">{view.error}</p> : null}
      {size === "card" && view.stage === "done" ? <p className="frame-note">{resultOf(view.result)}</p> : null}
      {size === "card" ? <Actions view={view} composer={composer} open={open} /> : null}
      <p className="frame-live" aria-live="polite">{quiet ? "" : view.stage === "done" ? resultOf(view.result) : said}</p>
    </Frame>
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
  return (
    <div className="frame-pick" role="group" aria-labelledby={id}>
      <p className="frame-ask" id={id}>{fieldLabel(action, pick.field)}: which “{pick.query}”?</p>
      <div className="frame-chips">
        {pick.candidates.map((candidate) => (
          <button key={candidate.id} type="button" className="frame-chip" onClick={() => { composer.pick(pick.field, candidate, pick.query); }}>
            {candidate.label} <small>{candidate.detail}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

function Actions({ view, composer, open }: { view: CardView; composer: FrameComposer; open: boolean }): ReactElement {
  const uncertain = view.errorCode === "may_have_run";
  return (
    <div className="frame-foot">
      {view.stage === "shown" ? (
        <button type="button" className="frame-btn" data-kind="primary" onClick={composer.review}>Review <kbd aria-hidden="true">⏎</kbd></button>
      ) : null}
      {open ? (
        <button type="button" className="frame-btn" data-kind="primary" disabled={!view.canConfirm} onClick={composer.confirm}>{uncertain ? "Check status" : view.label} <kbd aria-hidden="true">⏎</kbd></button>
      ) : null}
      {view.stage === "done" || uncertain || view.stage === "running" ? null : (
        <button type="button" className="frame-btn" data-kind="outline" onClick={composer.sendToAgent}>Send to agent <kbd aria-hidden="true">{MOD} ⏎</kbd></button>
      )}
      {view.stage === "running" ? null : (
        <button type="button" className="frame-btn" data-kind="ghost" onClick={composer.dismiss}>Dismiss <kbd aria-hidden="true">Esc</kbd></button>
      )}
    </div>
  );
}
