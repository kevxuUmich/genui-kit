import { useId, useState, type KeyboardEvent, type ReactElement, type ReactNode } from "react";

const STEPS: Record<string, (at: number, last: number) => number> = {
  ArrowRight: (at, last) => (at === last ? 0 : at + 1),
  ArrowLeft: (at, last) => (at === 0 ? last : at - 1),
  Home: () => 0,
  End: (_, last) => last,
};

export function Tabs({ label, tabs }: { label: string; tabs: { name: string; content: ReactNode }[] }): ReactElement {
  const id = useId();
  const [asked, setAsked] = useState(0);
  const open = Math.min(asked, tabs.length - 1);
  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = STEPS[event.key]?.(open, tabs.length - 1);
    if (next === undefined) return;
    event.preventDefault();
    setAsked(next);
    (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="genui-tabbed">
      <div className="genui-tabs" role="tablist" aria-label={label}>
        {tabs.map(({ name }, index) => (
          <button key={index} type="button" role="tab" id={`${id}t${String(index)}`} aria-controls={`${id}p${String(index)}`} aria-selected={index === open} tabIndex={index === open ? 0 : -1} className="genui-tab" onClick={() => { setAsked(index); }} onKeyDown={move}>
            {name}
          </button>
        ))}
      </div>
      {tabs.map(({ content }, index) => (
        <div key={index} role="tabpanel" id={`${id}p${String(index)}`} aria-labelledby={`${id}t${String(index)}`} tabIndex={0} hidden={index !== open} className="genui-panel">
          {content}
        </div>
      ))}
    </div>
  );
}
