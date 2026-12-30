import type { AllowanceDraft } from "@kevinxu-cmd/genui-kit";
import { useId, useState, type MouseEvent, type ReactElement, type RefObject } from "react";
import { grantText, limitFrom, problemIn, valuesOf, type LimitValues } from "./limits";

type Props = {
  offer: AllowanceDraft;
  first: RefObject<HTMLInputElement | null>;
  frozen: boolean;
  blocked: boolean;
  confirm: string;
  onCancel: () => void;
  onConfirm: (limit: AllowanceDraft, event: MouseEvent<HTMLButtonElement>) => void;
};
type Field = { name: keyof LimitValues; label: string; before?: string; after?: string };

const MONEY: Field[] = [{ name: "each", label: "Up to, each time", before: "$" }, { name: "total", label: "Up to, in total", before: "$" }];
const COUNT: Field[] = [{ name: "days", label: "Every", after: "days" }, { name: "times", label: "At most", after: "times" }];

export function LimitForm({ offer, first, frozen, blocked, confirm, onCancel, onConfirm }: Props): ReactElement {
  const id = useId();
  const [edits, edit] = useState<Partial<LimitValues>>({});
  const values = { ...valuesOf(offer), ...edits };
  const limit = limitFrom(offer, values);
  const problem = problemIn(limit);
  return (
    <form className="limit" aria-labelledby={id} onSubmit={(event) => { event.preventDefault(); }}
      onKeyDown={(event) => { if (event.key === "Enter" && event.repeat) event.preventDefault(); }}>
      <p className="limit-title" id={id}>{grantText(offer)}</p>
      <div className="limit-fields">
        {[...(offer.money ? MONEY : []), ...COUNT].map(({ name, label, before, after }, index) => (
          <label key={name} className="limit-field">
            <span className="limit-label">{label}</span>
            <span className="limit-box">
              {before}
              <input ref={index === 0 ? first : undefined} name={name} inputMode={before ? "decimal" : "numeric"} autoComplete="off" value={values[name]} readOnly={frozen}
                aria-invalid={problem?.field === name} aria-describedby={problem?.field === name ? `${id}-problem` : undefined}
                onChange={(event) => { edit({ ...edits, [name]: event.target.value }); }} />
              {after}
            </span>
          </label>
        ))}
      </div>
      <p className="limit-problem" id={`${id}-problem`} role="status">{problem?.text}</p>
      <div className="limit-actions">
        <button type="button" className="btn" data-kind="outline" disabled={frozen} onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn" data-kind="primary" disabled={blocked || problem !== null} onClick={(event) => { onConfirm(limit, event); }}>{confirm}</button>
      </div>
    </form>
  );
}
