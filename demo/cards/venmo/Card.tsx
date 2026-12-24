import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import { useState, type ReactElement } from "react";
import { dollars, type PaymentFields } from "./logic";
import "./card.css";

export function Card({ fields, mode, size, set, portrait }: LookAlikeProps<PaymentFields, null> & { portrait?: string | undefined }): ReactElement {
  const [draft, edit] = useState<string | null>(null);
  const recipient = typeof fields.recipient === "string" ? fields.recipient : "";
  const note = typeof fields.note === "string" ? fields.note : "";
  const amount = draft ?? (typeof fields.amount === "string" ? fields.amount : "");
  const invalid = amount !== "" && dollars(amount) === null;
  const locked = mode === "record";
  return (
    <div className="venmo" data-size={size}>
      <div className="venmo-head"><strong>venmo</strong><span>Simulated payment</span></div>
      <label className="venmo-to">
        {portrait ? <img src={portrait} alt="" /> : <span aria-hidden="true">{recipient.trim().replace(/^@/u, "").slice(0, 1).toUpperCase() || "@"}</span>}
        <textarea rows={1} aria-label="Recipient" placeholder="Name or @username" readOnly={locked} value={recipient} maxLength={60}
          onChange={(event) => { set({ recipient: event.target.value.replaceAll("\n", " ") }); }} />
      </label>
      <label className="venmo-amount">
        $<input inputMode="decimal" aria-label="Amount in dollars" placeholder="0" value={amount} readOnly={locked} aria-invalid={invalid}
          onBlur={() => { edit(null); }} onChange={(event) => {
            edit(event.target.value);
            set({ amount: dollars(event.target.value) });
          }} />
      </label>
      {invalid ? <span className="venmo-error">Enter a positive amount with up to two decimal places.</span> : null}
      <textarea rows={1} className="venmo-note" aria-label="Payment note" placeholder="What’s it for?" readOnly={locked} value={note} maxLength={200}
        onChange={(event) => { set({ note: event.target.value }); }} />
      <div className="venmo-foot">Private · No money will move</div>
    </div>
  );
}
