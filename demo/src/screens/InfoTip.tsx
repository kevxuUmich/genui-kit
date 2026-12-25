import { useId, type ReactElement, type ReactNode } from "react";
import { SymbolIcon } from "./Symbol";
import { useDecisionTip } from "./use-decision-tip";

type Props = { label: string; className?: string; trigger?: ReactNode; children: ReactNode };

export function InfoTip({ label, className = "gk-info", trigger, children }: Props): ReactElement {
  const id = useId();
  const { button, tip, open, show, leave, cancel, toggle, changed } = useDecisionTip();
  return (
    <div className={className} onPointerLeave={leave} onPointerEnter={cancel}>
      <button ref={button} className="gk-why" type="button" aria-expanded={open} aria-describedby={open ? id : undefined} aria-label={label} popoverTarget={id}
        onPointerEnter={(event) => { if (event.pointerType === "mouse") show(); }}
        onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) show(); }}
        onBlur={() => { tip.current?.hidePopover(); }}
        onClick={(event) => { event.preventDefault(); toggle(); }}>
        {trigger}
        <SymbolIcon name="info" />
      </button>
      <div ref={tip} id={id} role="tooltip" className="gk-tip" popover="auto"
        onBeforeToggle={(event) => { changed(event.newState === "open"); }}>
        {children}
      </div>
    </div>
  );
}
