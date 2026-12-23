import { useRef, useState, type ReactElement } from "react";
import { ActionIcon } from "./ActionIcon";
import { labelOf } from "./fields";
import { EXAMPLES, VIEW_EXAMPLE, type Pickable } from "./phrases";
import { SymbolIcon } from "./Symbol";

export function Suggestions({ onPick, search = false }: { onPick: (example: Pickable) => void; search?: boolean }): ReactElement {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const title = search ? "Search actions" : "Examples";
  const matches = [...EXAMPLES, VIEW_EXAMPLE].filter(({ action, text, tool }) => [action ? labelOf(action) : "Build a view", text, tool].join(" ").toLowerCase().includes(query.toLowerCase().trim()));
  return (
    <>
      <button type="button" className={search ? "icon-btn" : "examples"} title={title} aria-label={title} aria-haspopup="dialog" onClick={() => { dialog.current?.showModal(); }}>
        {search ? <SymbolIcon name="search" /> : <><SymbolIcon name="plus" /><span>Examples</span></>}
      </button>
      <dialog className="sheet" ref={dialog} aria-label={search ? title : "Example prompts"} onClose={() => { setQuery(""); }}>
        <div className="sheet-heading">
          {search ? <input type="search" placeholder={title} aria-label={title} value={query} onChange={(event) => { setQuery(event.target.value); }} /> : <h2>Example prompts</h2>}
          <button type="button" className="icon-btn" aria-label="Close examples" onClick={() => { dialog.current?.close(); }}><SymbolIcon name="close" /></button>
        </div>
        {matches.length === 0 ? <p>No matching actions.</p> : null}
        {matches.map((example) => (
          <button type="button" className="example" key={example.text} onClick={() => { dialog.current?.close(); onPick(example); }}>
            <ActionIcon action={example.action ?? "view"} />{example.text}
          </button>
        ))}
      </dialog>
    </>
  );
}
