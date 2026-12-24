import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import { useId, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactElement } from "react";
import {
  T0,
  T1,
  YOU,
  clashText,
  clashes,
  contextFor,
  dayOf,
  dayText,
  initials,
  keyMove,
  lengthOf,
  lengthText,
  peopleOf,
  pulled,
  rangeText,
  reach,
  sameSpan,
  spanOf,
  startText,
  toneOf,
  whenText,
  windowOf,
  type EventContext,
  type EventFields,
  type Hours,
  type Person,
  type Pull,
  type Span,
} from "./logic";
import { useDrag, type Drag, type DragHandlers } from "./use-drag";

export type EventProps = LookAlikeProps<EventFields, EventContext>;
export type Grip = { axis: "x" | "y"; minute: number; day: number };
export type Nudge = { mode: Pull["mode"]; along: number; across: number };
type Held = Grip & { mode: Pull["mode"] };
type Via = "key" | "pointer";

export type Edit = {
  span: Span | null;
  target: Span | null;
  around: EventContext | null;
  lanes: Person[];
  hours: Hours;
  title: string;
  via: Via;
  nudge: Nudge | null;
  editable: boolean;
  commit: (next: Span, via: Via) => void;
  press: (event: PointerEvent<HTMLElement>, grip: Grip) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  handlers: DragHandlers;
};

export const percent = (value: number) => `${String(value)}%`;
export const nudged = (value: number, by: number) => (by === 0 ? percent(value) : `calc(${String(value)}% + ${String(by)}px)`);
export const tone = (person: Person) => (person.id === YOU ? "you" : String(toneOf(person.label)));

export function titleOf(fields: EventFields): string {
  const title = fields.title?.trim() ?? "";
  return title === "" ? "New event" : title;
}

const pullOf = ({ dx, dy, data }: Drag<Held>): Pull =>
  data.axis === "x" ? { mode: data.mode, minutes: dx / data.minute, days: 0 } : { mode: data.mode, minutes: dy / data.minute, days: data.mode === "move" ? dx / data.day : 0 };

export function useEdit({ fields, context, set, mode }: EventProps): Edit {
  const span = spanOf(fields);
  const around = contextFor(fields, context);
  const hours = span ? windowOf(span) : { from: T0, to: T1 };
  const [via, setVia] = useState<Via>("pointer");
  const commit = (next: Span, how: Via) => {
    setVia(how);
    if (span && !sameSpan(span, next)) set({ start: next.start, end: next.end });
  };
  const { drag, begin, cancel, handlers } = useDrag<Held>((dropped) => {
    if (span) commit(pulled(span, pullOf(dropped), hours), "pointer");
  });
  const pull = span && drag ? reach(span, pullOf(drag), hours) : null;
  return {
    span,
    target: span && pull ? pulled(span, pull, hours) : span,
    around,
    lanes: around?.people ?? peopleOf(fields, null),
    hours,
    title: titleOf(fields),
    via,
    nudge: drag && pull ? { mode: pull.mode, along: pull.minutes * drag.data.minute, across: pull.days * drag.data.day } : null,
    editable: mode !== "record" && span !== null,
    commit,
    press: (event, grip) => {
      setVia("pointer");
      const handle = event.target instanceof Element && event.target.closest("[data-handle]") !== null;
      begin(event, { ...grip, mode: handle ? "resize" : "move" });
    },
    onKeyDown: (event) => {
      if (drag) {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        cancel();
        return;
      }
      const next = span ? keyMove(event.key, event.shiftKey, span, hours) : null;
      if (!next) return;
      event.preventDefault();
      commit(next, "key");
    },
    handlers,
  };
}

function Title({ value, readOnly, onChange }: { value: string; readOnly: boolean; onChange: (value: string) => void }): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="text"
      className="ev-title"
      aria-label="Title"
      autoComplete="off"
      placeholder={readOnly ? "No title" : "Add a title"}
      readOnly={readOnly}
      value={draft ?? value}
      onFocus={() => { setDraft(value); }}
      onBlur={() => { setDraft(null); }}
      onChange={(event) => {
        setDraft(event.target.value);
        onChange(event.target.value);
      }}
    />
  );
}

function Clock(): ReactElement {
  return (
    <svg className="ev-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="10" cy="10" r="7.25" />
      <path d="M10 6v4.25l2.75 1.75" />
    </svg>
  );
}

function Guests(): ReactElement {
  return (
    <svg className="ev-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="8" cy="7" r="3" />
      <path d="M3 16.5c.5-2.9 2.5-4.5 5-4.5s4.5 1.6 5 4.5" />
      <circle cx="14.5" cy="7.5" r="2.25" />
      <path d="M14.25 12c1.8.2 3 1.6 3.25 4" />
    </svg>
  );
}

export function Head({ edit, fields, set, mode }: { edit: Edit } & Pick<EventProps, "fields" | "set" | "mode">): ReactElement {
  const { target, around, lanes } = edit;
  const clash = target !== null && around !== null && clashes(target, around).length > 0;
  return (
    <div className="ev-head">
      <Title value={fields.title ?? ""} readOnly={mode === "record"} onChange={(title) => { set({ title }); }} />
      {target?.start.suggested && mode === "compose" ? <span className="ev-suggested">Suggested time</span> : null}
      <p className="ev-meta">
        <Clock />
        {target ? (
          <>
            <span className="ev-date">{dayText(dayOf(target.start))}</span>
            <span>{rangeText(target)}</span>
            <span className="ev-mut">{lengthText(lengthOf(target))}</span>
          </>
        ) : (
          <span className="ev-mut">No time yet</span>
        )}
      </p>
      <p className="ev-meta">
        <Guests />
        {lanes.map((person) => (
          <span key={person.id} className="ev-person">
            <span className="ev-avatar" data-portrait={person.id === YOU ? "You" : person.label} data-tone={tone(person)} aria-hidden="true">{person.id === YOU ? "Y" : initials(person.label)}</span>
            {person.id === YOU ? "You" : person.label}
          </span>
        ))}
        {target && around ? <span className="ev-clash" data-clash={clash ? "" : undefined}>{clashText(target, around)}</span> : null}
      </p>
    </div>
  );
}

export function Block({ edit, style, grip }: { edit: Edit; style: CSSProperties; grip: (event: PointerEvent<HTMLElement>) => Grip }): ReactElement | null {
  const hint = useId();
  const { span, target, around, title, nudge, editable, press, onKeyDown, handlers } = edit;
  if (!span || !target) return null;
  const clash = around !== null && clashes(target, around).length > 0 ? "" : undefined;
  const body = (
    <span className="ev-event-in">
      <b className="ev-event-name">{title}</b>
      <span className="ev-event-time">{rangeText(target)}</span>
      <span className="ev-event-start">{startText(target)}</span>
    </span>
  );
  if (!editable) {
    return <div className="ev-event" data-event="" data-clash={clash} style={style}>{body}</div>;
  }
  return (
    <>
      <button
        type="button"
        className="ev-event"
        data-event=""
        data-drag={nudge ? "" : undefined}
        data-clash={clash}
        style={style}
        aria-describedby={hint}
        onPointerDown={(event) => { press(event, grip(event)); }}
        onKeyDown={onKeyDown}
        {...handlers}
      >
        {body}
        <span className="ev-handle" data-handle="" aria-hidden="true" />
      </button>
      <span id={hint} className="ev-hint">{whenText(span)}. Up and down move it by 15 minutes, left and right by a day. Hold Shift with up or down to change how long it is.</span>
    </>
  );
}
