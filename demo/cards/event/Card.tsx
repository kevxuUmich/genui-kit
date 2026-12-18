import type { CSSProperties, MouseEvent, ReactElement } from "react";
import { YOU, dateNumber, dayOf, firstName, hourText, lengthOf, minutesOf, overlaps, placed, toDay, weekDays, weekOf, weekdayText, type Span } from "./logic";
import { Block, Head, nudged, percent, useEdit, type Edit, type EventProps } from "./parts";
import { Week } from "./Week";
import "./card.css";

export function Card(props: EventProps): ReactElement {
  return props.size === "panel" ? <Week {...props} /> : <Day {...props} />;
}

function Day(props: EventProps): ReactElement {
  const edit = useEdit(props);
  const { span } = edit;
  return (
    <div className="ev" data-size="card" data-via={edit.via}>
      <Head edit={edit} fields={props.fields} set={props.set} mode={props.mode} />
      {span ? (
        <>
          <Days edit={edit} span={span} />
          <Timeline edit={edit} span={span} />
        </>
      ) : null}
    </div>
  );
}

function Days({ edit, span }: { edit: Edit; span: Span }): ReactElement {
  const day = dayOf(span.start);
  return (
    <div className="ev-days" role="group" aria-label="Day">
      {weekDays(weekOf(day)).map((each) => (
        <button key={each} type="button" className="ev-day" aria-pressed={each === day} disabled={!edit.editable} onClick={() => { edit.commit(toDay(span, each), "pointer"); }}>
          <span>{weekdayText(each)}</span> <b>{dateNumber(each)}</b>
        </button>
      ))}
    </div>
  );
}

function Timeline({ edit, span }: { edit: Edit; span: Span }): ReactElement {
  const { target, lanes, hours, nudge, editable, commit } = edit;
  const range = hours.to - hours.from;
  const at = (minutes: number) => ((minutes - hours.from) / range) * 100;
  const shown = target ?? span;
  const day = dayOf(shown.start);
  const place = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("[data-event]")) return;
    const box = event.currentTarget.getBoundingClientRect();
    commit(placed(span, hours.from + ((event.clientX - box.left) / box.width) * range, day, hours), "pointer");
  };
  const block: CSSProperties = {
    left: nudged(at(minutesOf(span.start)), nudge?.mode === "move" ? nudge.along : 0),
    width: nudged((lengthOf(span) / range) * 100, nudge?.mode === "resize" ? nudge.along : 0),
  };
  return (
    <div className="ev-line" style={{ "--hours": range / 60, "--lanes": lanes.length } as CSSProperties} aria-hidden={editable ? undefined : true}>
      <div className="ev-hours" aria-hidden="true">
        {Array.from({ length: range / 60 + 1 }, (_, index) => hours.from + index * 60).map((mark) => (
          <span key={mark} style={{ left: percent(at(mark)) }}>{hourText(mark, hours)}</span>
        ))}
      </div>
      {lanes.map((person, index) => (
        <span key={person.id} className="ev-who" style={{ gridRow: index + 3 }} aria-hidden="true">{person.id === YOU ? "You" : firstName(person.label)}</span>
      ))}
      <div className="ev-track" data-late={at(minutesOf(shown.start) + lengthOf(shown) / 2) > 50 ? "" : undefined} onClick={editable ? place : undefined}>
        {lanes.map((person, index) => (
          <div key={person.id} className="ev-lane" style={{ "--lane": index } as CSSProperties} aria-hidden="true">
            {person.busy
              .filter((busy) => busy.day === day && busy.end > hours.from && busy.start < hours.to)
              .map((busy) => {
                const from = Math.max(busy.start, hours.from);
                const to = Math.min(busy.end, hours.to);
                return (
                  <div key={`${String(busy.start)}-${String(busy.end)}`} className="ev-busy" data-hit={overlaps(shown, busy) ? "" : undefined} style={{ left: percent(at(from)), width: percent(((to - from) / range) * 100) }}>
                    <span>{busy.title ?? "Busy"}</span>
                  </div>
                );
              })}
          </div>
        ))}
        <div
          className="ev-band"
          data-clash={lanes.some((person) => person.busy.some((busy) => overlaps(shown, busy))) ? "" : undefined}
          style={{ left: percent(at(minutesOf(shown.start))), width: percent((lengthOf(shown) / range) * 100) }}
          aria-hidden="true"
        />
        <Block
          edit={edit}
          style={block}
          grip={(event) => ({ axis: "x", minute: (event.currentTarget.parentElement?.getBoundingClientRect().width ?? range) / range, day: 0 })}
        />
      </div>
    </div>
  );
}
