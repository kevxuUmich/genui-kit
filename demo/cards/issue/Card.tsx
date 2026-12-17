import { useState, type ReactElement } from "react";
import { Avatar, Board, PriorityIcon, StatusIcon, type IssueProps } from "./Board";
import { PRIORITIES, contextFor, labelOf, placeOf } from "./logic";
import "./card.css";

export function Card({ fields, context, set, mode, size }: IssueProps): ReactElement {
  const board = contextFor(context);
  const place = placeOf(fields, board);
  const readOnly = mode === "record";
  const priority = typeof fields.priority === "string" && PRIORITIES[fields.priority] ? fields.priority : null;
  const title = fields.title?.trim() ?? "";
  const assignee = fields.assignee?.label ?? null;
  return (
    <div className="is" data-size={size}>
      <div className="is-head">
        <span className="is-key">{board?.nextId ?? "New issue"}</span>
        <Draft kind="title" label="Title" value={fields.title ?? ""} placeholder={readOnly ? "No title" : "Issue title"} readOnly={readOnly} onChange={(value) => { set({ title: value }); }} />
        <Draft kind="desc" label="Description" value={fields.description ?? ""} placeholder={readOnly ? "No description" : "Add a description"} readOnly={readOnly} onChange={(value) => { set({ description: value }); }} />
        <div className="is-props" role="group" aria-label="Properties">
          <span className="is-prop">
            <span className="is-sr">Status: </span>
            <StatusIcon status={place.status} />
            {labelOf(place.status, board)}
          </span>
          <span className="is-prop" data-empty={priority ? undefined : ""}>
            <span className="is-sr">Priority: </span>
            <PriorityIcon level={priority} />
            {priority ? PRIORITIES[priority] : "No priority"}
          </span>
          <span className="is-prop" data-empty={assignee ? undefined : ""}>
            <span className="is-sr">Assignee: </span>
            {assignee ? <Avatar name={assignee} /> : <span className="is-nobody" aria-hidden="true" />}
            {assignee ?? "Unassigned"}
          </span>
        </div>
      </div>
      <Board fields={fields} set={set} mode={mode} size={size} board={board} place={place} shown={{ id: board?.nextId ?? "New", title: title === "" ? "Untitled issue" : title, priority, assignee }} />
    </div>
  );
}

type DraftProps = { kind: "title" | "desc"; label: string; value: string; placeholder: string; readOnly: boolean; onChange: (value: string) => void };

function Draft({ kind, label, value, placeholder, readOnly, onChange }: DraftProps): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const shared = {
    className: `is-${kind}`,
    "aria-label": label,
    autoComplete: "off",
    placeholder,
    readOnly,
    value: draft ?? value,
    onFocus: () => { setDraft(value); },
    onBlur: () => { setDraft(null); },
  };
  return kind === "title" ? (
    <input type="text" {...shared} onChange={(event) => { setDraft(event.target.value); onChange(event.target.value); }} />
  ) : (
    <textarea rows={2} {...shared} onChange={(event) => { setDraft(event.target.value); onChange(event.target.value); }} />
  );
}
