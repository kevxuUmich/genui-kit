import { useId, useState, type ReactElement } from "react";
import { isDate, monthDayText, skipsText, spanText, usesText, weekdayText, workDays, type Edge, type Out } from "./logic";
import { Months, edgeName, useRange, type RangeEdit, type TimeOffProps } from "./Months";
import "./card.css";

export function Card(props: TimeOffProps): ReactElement {
  const edit = useRange(props);
  const panel = props.size === "panel";
  const team = panel ? (edit.around?.teamOut ?? []) : [];
  return (
    <div className="to" data-size={props.size}>
      <Head edit={edit} fields={props.fields} />
      {team.length > 0 ? <Team team={team} /> : null}
      <Months edit={edit} team={team} />
      <Note value={props.fields.note ?? ""} readOnly={props.mode === "record"} onChange={(note) => { props.set({ note }); }} />
    </div>
  );
}

function EdgeBox({ name, day, pressed, editable, onChoose }: { name: Edge; day: string | null; pressed: boolean; editable: boolean; onChoose: (origin: HTMLElement) => void }): ReactElement {
  const body = (
    <>
      <small>{edgeName(name)}</small> <b data-empty={day === null ? "" : undefined}>{day === null ? "Add a date" : <><span>{`${weekdayText(day)}, `}</span><span>{monthDayText(day)}</span></>}</b>
    </>
  );
  if (!editable) return <div className="to-edge">{body}</div>;
  return (
    <button type="button" className="to-edge" aria-pressed={pressed} onClick={(event) => { onChoose(event.currentTarget); }}>
      {body}
    </button>
  );
}

function Head({ edit, fields }: { edit: RangeEdit; fields: TimeOffProps["fields"] }): ReactElement {
  const { shown, sweeping, edge, around, editable } = edit;
  const dayOf = (name: Edge) => (shown && (sweeping || isDate(fields[name])) ? shown[name] : null);
  const used = shown && around ? workDays(shown.from, shown.to, around.holidays) : null;
  return (
    <div className="to-head">
      <div className="to-range" role="group" aria-label="Dates">
        {(["from", "to"] as const).map((name) => (
          <EdgeBox key={name} name={name} day={dayOf(name)} pressed={edge === name} editable={editable} onChoose={(origin) => { edit.choose(name, origin); }} />
        ))}
      </div>
      <div className="to-sum" data-over={used && around && used.days > around.daysLeft ? "" : undefined}>
        {used && around ? (
          <>
            <p>{usesText(used.days, around.daysLeft)}</p>
            {used.skipped.length > 0 ? <p>{skipsText(used.skipped)}</p> : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

function Team({ team }: { team: Out[] }): ReactElement {
  const head = useId();
  return (
    <div className="to-team">
      <span id={head} className="to-team-head">Also out</span>
      <ul role="list" aria-labelledby={head}>
        {team.map((out, lane) => (
          <li key={out.label}>
            <span className="to-swatch" data-tone={lane % 6} aria-hidden="true" />
            <span>{out.label}</span>
            <span className="to-mut">{spanText(out)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Note({ value, readOnly, onChange }: { value: string; readOnly: boolean; onChange: (value: string) => void }): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="to-note">
      <span>Note</span>
      <input
        type="text"
        autoComplete="off"
        placeholder={readOnly ? "No note" : "Add a note"}
        readOnly={readOnly}
        value={draft ?? value}
        onFocus={() => { setDraft(value); }}
        onBlur={() => { setDraft(null); }}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(event.target.value);
        }}
      />
    </label>
  );
}
