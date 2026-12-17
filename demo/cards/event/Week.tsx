import type { CSSProperties, MouseEvent, ReactElement } from "react";
import { dateNumber, dayOf, hourText, lengthOf, minutesOf, overlaps, placed, weekDays, weekOf, weekdayText, type Span } from "./logic";
import { Block, Head, nudged, percent, tone, useEdit, type Edit, type EventProps } from "./parts";

export function Week(props: EventProps): ReactElement {
  const edit = useEdit(props);
  const { span } = edit;
  return (
    <div className="ev" data-size="panel" data-via={edit.via}>
      <Head edit={edit} fields={props.fields} set={props.set} mode={props.mode} />
      {span ? <Grid edit={edit} span={span} /> : null}
    </div>
  );
}

function Grid({ edit, span }: { edit: Edit; span: Span }): ReactElement {
  const { target, lanes, hours, nudge, editable, commit } = edit;
  const range = hours.to - hours.from;
  const at = (minutes: number) => ((minutes - hours.from) / range) * 100;
  const shown = target ?? span;
  const days = weekDays(weekOf(dayOf(span.start)));
  const column = (day: string) => (days.indexOf(day) / 7) * 100;
  const place = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("[data-event]")) return;
    const box = event.currentTarget.getBoundingClientRect();
    const day = days[Math.min(6, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * 7)))] ?? dayOf(span.start);
    commit(placed(span, hours.from + ((event.clientY - box.top) / box.height) * range, day, hours), "pointer");
  };
  const block: CSSProperties = {
    left: nudged(column(dayOf(span.start)), nudge?.mode === "move" ? nudge.across : 0),
    top: nudged(at(minutesOf(span.start)), nudge?.mode === "move" ? nudge.along : 0),
    height: nudged((lengthOf(span) / range) * 100, nudge?.mode === "resize" ? nudge.along : 0),
  };
  const clash = lanes.some((person) => person.busy.some((busy) => overlaps(shown, busy))) ? "" : undefined;
  return (
    <div className="ev-week" style={{ "--hours": range / 60, "--lanes": lanes.length } as CSSProperties} aria-hidden={editable ? undefined : true}>
      <div className="ev-week-days" aria-hidden="true">
        {days.map((day) => (
          <span key={day} className="ev-week-day" data-on={day === dayOf(shown.start) ? "" : undefined}>
            {weekdayText(day)} <b>{dateNumber(day)}</b>
          </span>
        ))}
      </div>
      <div className="ev-week-hours" aria-hidden="true">
        {Array.from({ length: range / 60 + 1 }, (_, index) => hours.from + index * 60).map((mark) => (
          <span key={mark} style={{ top: percent(at(mark)) }}>{hourText(mark, hours)}</span>
        ))}
      </div>
      <div className="ev-grid" onClick={editable ? place : undefined}>
        {days.map((day) => (
          <div key={day} className="ev-col" aria-hidden="true">
            {lanes.flatMap((person, lane) =>
              person.busy
                .filter((busy) => busy.day === day && busy.end > hours.from && busy.start < hours.to)
                .map((busy) => {
                  const from = Math.max(busy.start, hours.from);
                  const to = Math.min(busy.end, hours.to);
                  return (
                    <div
                      key={`${person.id}-${String(busy.start)}`}
                      className="ev-busy"
                      data-tone={tone(person)}
                      data-hit={overlaps(shown, busy) ? "" : undefined}
                      style={{ "--lane": lane, top: percent(at(from)), height: percent(((to - from) / range) * 100) } as CSSProperties}
                    />
                  );
                }),
            )}
          </div>
        ))}
        {nudge ? (
          <div
            className="ev-ghost"
            data-clash={clash}
            style={{ left: percent(column(dayOf(shown.start))), top: percent(at(minutesOf(shown.start))), height: percent((lengthOf(shown) / range) * 100) }}
            aria-hidden="true"
          />
        ) : null}
        <Block
          edit={edit}
          style={block}
          grip={(event) => {
            const box = event.currentTarget.parentElement?.getBoundingClientRect();
            return { axis: "y", minute: (box?.height ?? range) / range, day: (box?.width ?? 7) / 7 };
          }}
        />
      </div>
    </div>
  );
}
