import type { Composer as Kit } from "@kevinxu-cmd/genui-kit/react";
import { useState, type ReactElement, type RefObject } from "react";
import { ActionIcon } from "./ActionIcon";
import { DecisionLine } from "./DecisionLine";
import type { Path } from "./watch";
import { CardFrame } from "./CardFrame";
import { labelOf } from "./fields";
import { Suggestions } from "./Suggestions";
import type { PickExample } from "./use-screen";
import { ToolStack } from "./Details";
import { useDictation } from "./use-dictation";
import { SymbolIcon } from "./Symbol";

type BoxProps = {
  composer: Kit;
  label: string;
  placeholder: string;
  hand: PickExample;
  field: RefObject<HTMLTextAreaElement | null>;
  onTake?: ((text: string) => void) | undefined;
};

const LIMIT = 300;
const SEND = { key: "Enter", metaKey: true, ctrlKey: false, shiftKey: false, preventDefault: () => undefined };

function said(composer: Kit): string {
  const { ui, card } = composer;
  if (card) return "";
  if (ui.kind === "ghost") return `${labelOf(ui.action)}. Tab takes it.`;
  return ui.kind === "choose" ? `${labelOf(ui.options[0])}, or ${labelOf(ui.options[1])}?` : "";
}

export function Status({ composer, quiet }: { composer: Kit; quiet: boolean }): ReactElement {
  return <p className="sr" role="status" aria-label="Action suggestion">{quiet ? "" : said(composer)}</p>;
}

type DecisionProps = { composer: Kit; path: Path };

export function DraftCard({ composer, quiet, path }: DecisionProps & { quiet: boolean }): ReactElement | null {
  const { card, line } = composer;
  if (!card) return null;
  const info = line ? <DecisionLine line={line} path={path} inCard /> : null;
  return <CardFrame view={card} composer={composer} size="card" quiet={quiet} info={info} />;
}

export function SuggestionRow({ composer, path }: DecisionProps): ReactElement | null {
  const { ui, line, card } = composer;
  if (card || (!line && ui.kind !== "ghost" && ui.kind !== "choose")) return null;
  return (
    <div className="gk-row" data-state={ui.kind}>
      <Pills composer={composer} />
      {line && <DecisionLine line={line} path={path} />}
    </div>
  );
}

export function Pills({ composer }: { composer: Kit }): ReactElement | null {
  const { ui } = composer;
  if (ui.kind === "ghost") {
    return (
      <div className="gk-sugg">
        <button type="button" className="pill" data-ghost="" onClick={() => { composer.force(ui.action); }}>
          <span data-tool={ui.action}><ActionIcon action={ui.action} /></span>
          {labelOf(ui.action)}
          <kbd aria-hidden="true">Tab</kbd>
        </button>
      </div>
    );
  }
  if (ui.kind !== "choose") return null;
  return (
    <div className="gk-sugg" role="group" aria-label="Which did you mean?">
      <span className="pill-q" aria-hidden="true">Did you mean</span>
      {ui.options.map((action) => (
        <button key={action} type="button" className="pill" onClick={() => { composer.force(action); }}>
          <span data-tool={action}><ActionIcon action={action} /></span>
          {labelOf(action)}
        </button>
      ))}
    </div>
  );
}

export function ToolHint({ active }: { active: boolean }): ReactElement | null {
  const [hidden, hide] = useState(false);
  if (hidden || !active) return null;
  return (
    <div className="hint">
      <ToolStack />
      <span>Try an example or type a task for Pip</span>
      <button type="button" className="icon-btn" aria-label="Dismiss tip" onClick={() => { hide(true); }}><SymbolIcon name="close" /></button>
    </div>
  );
}

export function ComposerBox({ composer, label, placeholder, hand, field, onTake }: BoxProps): ReactElement {
  const speech = useDictation(onTake ? "" : composer.text, onTake ?? composer.setText, LIMIT);
  function edit(text: string) {
    speech.cancel();
    if (onTake) onTake(text.startsWith(composer.text) ? text.slice(composer.text.length) : text);
    else composer.setText(text);
  }
  const listening = speech.preview !== null;
  const micLabel = speech.stopping ? "Finishing dictation" : listening ? "Stop dictation" : "Dictate message";
  const running = composer.card?.stage === "running" || composer.card?.errorCode === "may_have_run";
  return (
    <div className="composer">
      <textarea
        ref={field}
        rows={1}
        enterKeyHint="send"
        aria-label={label}
        placeholder={placeholder}
        maxLength={LIMIT}
        value={speech.preview ?? composer.text}
        readOnly={speech.stopping}
        onPointerDown={speech.stopping ? undefined : () => { speech.cancel(); onTake?.(""); }}
        onChange={(event) => { edit(event.target.value); }}
        onKeyDown={speech.stopping ? undefined : composer.onKeyDown}
      />
      <Suggestions onPick={(example) => { hand(example); field.current?.focus(); }} />
      {speech.supported && (
        <button type="button" className="icon-btn dictate" aria-label={micLabel}
          title={micLabel} disabled={running || speech.stopping} onClick={(event) => { event.currentTarget.focus(); speech.toggle(); }}
          onMouseDown={(event) => { event.preventDefault(); }} onBlur={speech.stopping ? undefined : speech.cancel} onKeyDown={(event) => { if (event.key === "Escape") speech.cancel(); }}>
          <SymbolIcon name={listening ? "stop" : "microphone"} />
        </button>
      )}
      {speech.supported && <span role="status" className={speech.notice ? "speech-notice" : "sr"}>{speech.notice || (speech.stopping ? micLabel : listening ? "Listening" : "")}</span>}
      <button type="button" className="send" aria-label="Send" disabled={listening || running || !composer.text.trim()} onClick={() => { composer.onKeyDown(SEND); }}>
        <svg className="i" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 15.5v-11M5.5 9 10 4.5 14.5 9" /></svg>
      </button>
    </div>
  );
}
