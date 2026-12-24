import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import { useId, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type ReactElement } from "react";
import {
  addDays,
  addMonths,
  contextFor,
  dateNumber,
  daysBetween,
  follow,
  fullText,
  isWeekend,
  monthOf,
  monthText,
  outOn,
  rangeOf,
  step,
  sweep as ordered,
  weeksOf,
  type Edge,
  type Out,
  type Range,
  type TimeOffContext,
  type TimeOffFields,
} from "./logic";
import { useSweep, type SweepHandlers } from "./use-sweep";

export type TimeOffProps = LookAlikeProps<TimeOffFields, TimeOffContext>;
type Pin = { key: string; month: string | null; edge: Edge };

export type RangeEdit = {
  range: Range | null;
  shown: Range | null;
  sweeping: boolean;
  edge: Edge;
  active: string | null;
  view: string | null;
  around: TimeOffContext | null;
  editable: boolean;
  choose: (edge: Edge, origin: HTMLElement) => void;
  page: (by: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  handlers: SweepHandlers;
};

const STEPS: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const keyOf = (range: Range | null) => (range ? `${range.from}/${range.to}` : "");
export const otherEdge = (edge: Edge): Edge => (edge === "from" ? "to" : "from");
export const edgeName = (edge: Edge) => (edge === "from" ? "From" : "To");

function shownIn(within: Element | null): number {
  const months = within ? [...within.querySelectorAll("[data-month]")].filter((month) => month.getClientRects().length > 0).length : 0;
  return Math.max(1, months);
}

export function useRange({ fields, context, set, mode }: TimeOffProps): RangeEdit {
  const range = rangeOf(fields);
  const around = contextFor(context);
  const today = around?.today;
  const key = keyOf(range);
  const [pin, setPin] = useState<Pin | null>(null);
  const live = pin?.key === key ? pin : null;
  const edge = live?.edge ?? "from";
  const view = live?.month ?? (range ? monthOf(range.from) : today === undefined ? null : monthOf(today));
  const base = range ?? (today === undefined ? null : { from: today, to: today });
  const turnTo = (day: string, shown: number) => (view === null ? monthOf(day) : follow(view, day, shown));

  const commit = (next: Range, nextEdge: Edge, month: string | null) => {
    setPin({ key: keyOf(next), month, edge: nextEdge });
    const patch = { ...(fields.from === next.from ? {} : { from: next.from }), ...(fields.to === next.to ? {} : { to: next.to }) };
    if (Object.keys(patch).length > 0) set(patch);
  };
  const { sweep, cancel, handlers } = useSweep(
    ({ anchor, over }) => {
      commit(ordered(anchor, over), edge, view);
    },
    (day) => {
      commit(base ? step(base, edge, daysBetween(base[edge], day), today) : { from: day, to: day }, otherEdge(edge), view);
    },
  );

  return {
    range,
    shown: sweep ? ordered(sweep.anchor, sweep.over) : range,
    sweeping: sweep !== null,
    edge,
    active: base?.[edge] ?? null,
    view,
    around,
    editable: mode !== "record",
    choose: (next, origin) => {
      setPin({ key, month: base ? turnTo(base[next], shownIn(origin.closest(".to"))) : view, edge: next });
    },
    page: (by) => {
      if (view !== null) setPin({ key, month: addMonths(view, by), edge });
    },
    onKeyDown: (event) => {
      if (sweep) {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        cancel();
        return;
      }
      if (base === null) return;
      const by = STEPS[event.key];
      if (by !== undefined) {
        event.preventDefault();
        const next = step(base, edge, by, today);
        commit(next, edge, turnTo(next[edge], shownIn(event.currentTarget)));
      } else if (event.key === "Enter") {
        event.preventDefault();
        setPin({ key, month: turnTo(base[otherEdge(edge)], shownIn(event.currentTarget)), edge: otherEdge(edge) });
      }
    },
    onFocus: (event) => {
      if (base === null || view === null || event.target !== event.currentTarget || !event.currentTarget.matches(":focus-visible")) return;
      const month = follow(view, base[edge], shownIn(event.currentTarget));
      if (month !== view) setPin({ key, month, edge });
    },
    handlers,
  };
}

function Chevron({ back }: { back: boolean }): ReactElement {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d={back ? "M12.5 5 7.5 10l5 5" : "m7.5 5 5 5-5 5"} />
    </svg>
  );
}

type DayProps = { day: string; column: number; id: string; edit: RangeEdit; team: Out[] };

function Day({ day, column, id, edit, team }: DayProps): ReactElement {
  const { shown, active, around } = edit;
  const holiday = around?.holidays.find((each) => each.date === day);
  const isFrom = shown?.from === day;
  const isTo = shown?.to === day;
  const rowStart = column === 0 || day.endsWith("-01");
  const rowEnd = column === 6 || monthOf(addDays(day, 1)) !== monthOf(day);
  const lanes = outOn(day, team);
  const notes = [
    isFrom && isTo ? "the only day off" : isFrom ? "first day off" : isTo ? "last day off" : "",
    holiday?.name ?? "",
    ...lanes.map((lane) => `${team[lane]?.label ?? ""} is out`),
  ].filter((note) => note !== "");
  const inRange = shown !== null && shown.from <= day && day <= shown.to;
  return (
    <span
      id={`${id}-${day}`}
      role="gridcell"
      className="to-day"
      data-day={day}
      data-in={inRange ? "" : undefined}
      data-edge={isFrom && isTo ? "both" : isFrom ? "from" : isTo ? "to" : undefined}
      data-row-start={rowStart ? "" : undefined}
      data-row-end={rowEnd ? "" : undefined}
      data-weekend={isWeekend(day) ? "" : undefined}
      data-holiday={holiday ? "" : undefined}
      data-active={day === active ? "" : undefined}
      aria-selected={inRange}
      aria-disabled={around !== null && day < around.today ? true : undefined}
      aria-label={[fullText(day), ...notes].join(", ")}
    >
      <span className="to-num">{dateNumber(day)}</span>
      {lanes.map((lane) => {
        const out = team[lane];
        return out ? (
          <span
            key={out.label}
            className="to-out"
            data-tone={lane % 6}
            data-start={day === out.from || rowStart ? "" : undefined}
            data-end={day === out.to || rowEnd ? "" : undefined}
            style={{ "--lane": lane } as CSSProperties}
            aria-hidden="true"
          />
        ) : null;
      })}
    </span>
  );
}

function Month({ month, id, edit, team }: { month: string; id: string; edit: RangeEdit; team: Out[] }): ReactElement {
  return (
    <div className="to-month" data-month={month} role="rowgroup">
      <div className="to-month-name" aria-hidden="true">{monthText(month)}</div>
      <div className="to-weekdays" aria-hidden="true">
        {WEEKDAYS.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      {weeksOf(month).map((week) => (
        <div key={week.find((day): day is string => day !== null) ?? month} className="to-week" role="row">
          {week.map((day, column) =>
            day === null ? (
              <span key={`pad-${String(column)}`} className="to-pad" role="gridcell" aria-hidden="true" />
            ) : (
              <Day key={day} day={day} column={column} id={id} edit={edit} team={team} />
            ),
          )}
        </div>
      ))}
    </div>
  );
}

export function Months({ edit, team }: { edit: RangeEdit; team: Out[] }): ReactElement | null {
  const id = useId();
  const hint = useId();
  const { view, edge, active, around, editable } = edit;
  if (view === null) return null;
  const months = [view, addMonths(view, 1)];
  const target = active !== null && months.includes(monthOf(active)) ? `${id}-${active}` : undefined;
  return (
    <div className="to-cal">
      {editable ? (
        <>
          <button type="button" className="to-nav" data-dir="prev" aria-label="Previous month" disabled={around !== null && view <= monthOf(around.today)} onClick={() => { edit.page(-1); }}>
            <Chevron back />
          </button>
          <button type="button" className="to-nav" data-dir="next" aria-label="Next month" onClick={() => { edit.page(1); }}>
            <Chevron back={false} />
          </button>
        </>
      ) : null}
      <div
        className="to-grid"
        role={editable ? "grid" : undefined}
        tabIndex={editable ? 0 : undefined}
        aria-hidden={editable ? undefined : true}
        aria-label={editable ? "Dates off" : undefined}
        aria-describedby={editable ? hint : undefined}
        aria-multiselectable={editable ? true : undefined}
        aria-activedescendant={editable ? target : undefined}
        onKeyDown={editable ? edit.onKeyDown : undefined}
        onFocus={editable ? edit.onFocus : undefined}
        {...(editable ? edit.handlers : {})}
      >
        {months.map((month) => (
          <Month key={month} month={month} id={id} edit={edit} team={team} />
        ))}
      </div>
      {editable ? (
        <span id={hint} className="to-hint">
          {`Left and right move ${edgeName(edge)} by a day, up and down by a week. Enter switches to ${edgeName(otherEdge(edge))}.`}
        </span>
      ) : null}
    </div>
  );
}
