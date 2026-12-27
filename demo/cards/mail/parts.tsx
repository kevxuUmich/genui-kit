import type { Candidate } from "@kevinxu-cmd/genui-kit";
import { useRef, useState, type KeyboardEvent, type ReactElement, type Ref } from "react";
import { fileKind, initials, neighbour, toneOf } from "./logic";

type DraftProps = {
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
  className: string;
  id?: string;
  "aria-label"?: string;
  placeholder?: string;
};

const removeKey = (event: KeyboardEvent, remove: () => void) => {
  if (event.key !== "Backspace" && event.key !== "Delete") return;
  event.preventDefault();
  remove();
};

function useDraft(value: string, onChange: (value: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? value,
    onFocus: () => { setDraft(value); },
    onBlur: () => { setDraft(null); },
    onChange: (event: { target: { value: string } }) => {
      setDraft(event.target.value);
      onChange(event.target.value);
    },
  };
}

export function Line({ value, onChange, ref, ...field }: DraftProps & { ref?: Ref<HTMLInputElement> }): ReactElement {
  const draft = useDraft(value, onChange);
  return <input type="text" autoComplete="off" ref={ref} {...field} {...draft} />;
}

export function Text({ value, onChange, ref, rows, ...field }: DraftProps & { rows: number; ref?: Ref<HTMLTextAreaElement> }): ReactElement {
  const draft = useDraft(value, onChange);
  return <textarea rows={rows} ref={ref} {...field} {...draft} />;
}

export function Cross(): ReactElement {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M3 3l6 6" />
      <path d="M9 3l-6 6" />
    </svg>
  );
}

type PeopleProps = {
  people: Candidate[];
  labelledBy: string;
  editable: boolean;
  addresses: boolean;
  onRemove: (person: Candidate) => void;
  onEmptied: () => void;
};

export function People({ people, labelledBy, editable, addresses, onRemove, onEmptied }: PeopleProps): ReactElement {
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  if (people.length === 0) return <p className="mail-empty">No one yet</p>;
  const remove = (person: Candidate) => {
    const next = neighbour(people.map((one) => one.id), person.id);
    const target = next === null ? undefined : buttons.current.get(next);
    if (target) target.focus();
    else onEmptied();
    onRemove(person);
  };
  return (
    <ul className="mail-people" aria-labelledby={labelledBy}>
      {people.map((person) => (
        <li key={person.id} className="mail-person" title={person.detail}>
          <span className="mail-avatar" data-portrait={person.label} data-tone={toneOf(person.label)} aria-hidden="true">{initials(person.label)}</span>
          <span className="mail-identity">
            <span className="mail-name">{person.label}</span>
            {addresses ? <span className="mail-address">{person.detail}</span> : null}
          </span>
          {editable ? (
            <button
              type="button"
              className="mail-x"
              aria-label={`Remove ${person.label}`}
              ref={(node) => {
                if (node) buttons.current.set(person.id, node);
                return () => { buttons.current.delete(person.id); };
              }}
              onClick={() => { remove(person); }}
              onKeyDown={(event) => { removeKey(event, () => { remove(person); }); }}
            >
              <Cross />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export type FilePreview = { src: string; alt: string };
type FileProps = { file: Candidate; preview: FilePreview | undefined; editable: boolean; onRemove: () => void };

export function FileChip({ file, preview, editable, onRemove }: FileProps): ReactElement {
  const dialog = useRef<HTMLDialogElement>(null);
  const kind = fileKind(file.label);
  const label = (
    <span className="mail-file-text">
      <span className="mail-file-name">{file.label}</span>
      <span className="mail-file-where">{file.detail}</span>
    </span>
  );
  return (
    <div className="mail-file">
      {preview ? (
        <>
          <button type="button" className="mail-preview" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
            <img src={preview.src} alt="Preview" />
            {label}
          </button>
          <dialog className="mail-viewer" ref={dialog} aria-label={file.label}>
            <div className="mail-bar">
              <span className="mail-file-name">{file.label}</span>
              <button type="button" className="mail-x" aria-label="Close preview" onClick={() => dialog.current?.close()}><Cross /></button>
            </div>
            <img src={preview.src} alt={preview.alt} />
          </dialog>
        </>
      ) : (
        <span className="mail-file-info">
          <span className="mail-kind" data-kind={kind} aria-hidden="true">{kind}</span>
          {label}
        </span>
      )}
      {editable ? (
        <button type="button" className="mail-x" aria-label={`Remove ${file.label}`} onClick={onRemove} onKeyDown={(event) => { removeKey(event, onRemove); }}>
          <Cross />
        </button>
      ) : null}
    </div>
  );
}
