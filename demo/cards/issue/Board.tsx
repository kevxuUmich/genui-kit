import type { LookAlikeProps } from "genui-kit/react";
import { useId, useRef, type KeyboardEvent, type ReactElement } from "react";
import { columnsOf, initials, labelOf, moveColumn, moveWithin, othersIn, toneOf, type BoardContext, type BoardIssue, type Column, type IssueFields, type Place } from "./logic";
import { useBoardDrag } from "./use-board-drag";

export type IssueProps = LookAlikeProps<IssueFields, BoardContext>;
type Shown = Pick<BoardIssue, "id" | "title" | "priority" | "assignee">;
type Entry = BoardIssue | "new";

const PIE: Partial<Record<string, string>> = {
  prog: "M7 7V3.5a3.5 3.5 0 0 1 0 7Z",
  rev: "M7 7V3.5a3.5 3.5 0 1 1-3.5 3.5Z",
};

export function StatusIcon({ status }: { status: string }): ReactElement {
  const pie = PIE[status];
  return (
    <svg className="is-icon" data-status={status} viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      {status === "done" ? (
        <>
          <circle cx="7" cy="7" r="6.25" className="is-fill" />
          <path d="m4.4 7.1 1.8 1.8 3.4-3.6" className="is-tick" />
        </>
      ) : (
        <>
          <circle cx="7" cy="7" r="5.5" className="is-ring" />
          {pie ? <path d={pie} className="is-fill" /> : null}
        </>
      )}
    </svg>
  );
}

const BARS = { high: 3, medium: 2, low: 1 } as const;

export function PriorityIcon({ level }: { level: string | null }): ReactElement {
  if (level === "urgent") {
    return (
      <svg className="is-icon" data-priority="urgent" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
        <rect x="1" y="1" width="12" height="12" rx="3" className="is-fill" />
        <path d="M7 3.75v3.9M7 10.1v.15" className="is-tick" />
      </svg>
    );
  }
  const lit = level === "high" || level === "medium" || level === "low" ? BARS[level] : 0;
  return (
    <svg className="is-icon" data-priority={level ?? "none"} viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      {[0, 1, 2].map((bar) =>
        lit === 0 ? (
          <rect key={bar} x={1.5 + bar * 4} y="6.25" width="3" height="1.5" rx="0.75" className="is-dim" />
        ) : (
          <rect key={bar} x={1.5 + bar * 4} y={9 - bar * 3} width="3" height={3 + bar * 3} rx="0.75" className={bar < lit ? "is-fill" : "is-dim"} />
        ),
      )}
    </svg>
  );
}

export function Avatar({ name }: { name: string }): ReactElement {
  return (
    <span className="is-avatar" data-tone={toneOf(name)} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

function IssueBody({ issue }: { issue: Shown }): ReactElement {
  return (
    <>
      <span className="is-issue-top">
        <PriorityIcon level={issue.priority} />
        <span className="is-issue-key">{issue.id}</span>
        {issue.assignee ? <Avatar name={issue.assignee} /> : null}
      </span>
      <span className="is-issue-title">{issue.title}</span>
    </>
  );
}

function withNew(others: BoardIssue[], at: number): Entry[] {
  if (at < 0) return others;
  return [...others.slice(0, at), "new", ...others.slice(at)];
}

function scrollBoard(event: KeyboardEvent<HTMLDivElement>): void {
  if (event.currentTarget !== event.target || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
  const [first, second] = event.currentTarget.children;
  if (!first || !second) return;
  const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
  event.preventDefault();
  event.currentTarget.scrollBy({ left: event.key === "ArrowRight" ? step : -step });
}

type LaneProps = { column: Column; entries: Entry[]; size: IssueProps["size"]; fresh: ReactElement; height: number | undefined };

function Lane({ column, entries, size, fresh, height }: LaneProps): ReactElement {
  return (
    <div className="is-col" data-column={column.id} role="group" aria-label={`${column.label}, ${String(entries.length)} issues`}>
      <div className="is-col-head" aria-hidden="true">
        <StatusIcon status={column.id} />
        <span>{column.label}</span>
        <span className="is-count">{entries.length}</span>
      </div>
      <ol className="is-list">
        {entries.map((entry, index) => {
          if (entry === "new" && height !== undefined) {
            return <li key={`slot-${String(index)}`} className="is-slot" style={{ height }} aria-hidden="true" />;
          }
          if (entry === "new") return <li key="new" className="is-item" data-flip="new">{fresh}</li>;
          return (
            <li key={entry.id} className="is-item" data-flip={entry.id}>
              {size === "panel" ? (
                <div className="is-issue"><IssueBody issue={entry} /></div>
              ) : (
                <div className="is-faint" aria-hidden="true"><i /><i /></div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function Board({ fields, set, mode, size, board, place, shown }: Pick<IssueProps, "fields" | "set" | "mode" | "size"> & { board: BoardContext | null; place: Place; shown: Shown }): ReactElement {
  const frame = useRef<HTMLDivElement>(null);
  const lanes = useRef<HTMLDivElement>(null);
  const hint = useId();
  const editable = mode !== "record";
  const columns = columnsOf(board);
  const commit = (next: Place) => {
    const patch = { ...(fields.status === next.status ? {} : { status: next.status }), ...(fields.position === next.position ? {} : { position: next.position }) };
    if (Object.keys(patch).length > 0) set(patch);
  };
  const keyMove = (key: string): Place | null => {
    if (key === "ArrowLeft" || key === "ArrowRight") return moveColumn(place, key === "ArrowLeft" ? -1 : 1, columns);
    if (board && (key === "ArrowUp" || key === "ArrowDown")) return { status: place.status, ...moveWithin(place, key === "ArrowUp" ? -1 : 1, board) };
    return null;
  };
  const { lift, handlers, onKeyDown } = useBoardDrag({ frame, lanes, home: place, commit, keyMove });
  const at = lift?.target ?? place;
  const count = (status: string) => othersIn(status, board).length + (at.status === status ? 1 : 0);
  const position = `${labelOf(place.status, board)}, ${String(place.position + 1)} of ${String(count(place.status))}`;
  const fresh = editable ? (
    <button type="button" className="is-issue" data-new="" aria-describedby={hint} onKeyDown={onKeyDown}>
      <IssueBody issue={shown} />
    </button>
  ) : (
    <div className="is-issue" data-new="">
      <IssueBody issue={shown} />
    </div>
  );
  return (
    <div ref={frame} className="is-board" data-dragging={lift ? "" : undefined} {...(editable ? handlers : {})}>
      <div ref={lanes} className="is-lanes" role="group" aria-label="Issue board" tabIndex={0} onKeyDown={scrollBoard}>
        {columns.map((column) => (
          <Lane
            key={column.id}
            column={column}
            entries={withNew(othersIn(column.id, board), at.status === column.id ? at.position : -1)}
            size={size}
            fresh={fresh}
            height={lift?.height}
          />
        ))}
      </div>
      {lift ? (
        <div className="is-issue is-lift" data-new-lift="" aria-hidden="true" style={{ width: lift.width, translate: `${String(lift.x)}px ${String(lift.y)}px`, rotate: `${String(lift.tilt)}deg` }}>
          <IssueBody issue={shown} />
        </div>
      ) : null}
      {editable ? (
        <span id={hint} className="is-sr">
          {position}. Up and down move it within its column, left and right to the next column.
        </span>
      ) : null}
    </div>
  );
}
