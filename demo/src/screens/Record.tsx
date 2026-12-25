import type { JsonObject } from "@kevinxu-cmd/genui-kit";
import type { Attached, CardView } from "@kevinxu-cmd/genui-kit/react";
import type { ReactElement } from "react";
import { labelOf, summary, toolOf } from "./fields";

export type Undo = CardView["undo"];
export type Entry = { kind: "ran" | "sent" | "alone"; title: string; detail: string | null; meta: string; amount?: string | null; run?: { action: string; key: string }; undo?: Undo };

export const receipts = new Map([["calculate", "Calculation saved"], ["send_money", "Venmo · simulated payment"], ["trade_stocks", "Robinhood · simulated order"], ["buy_product", "Amazon · simulated order"]]);

export const metaOf = (action: string): string => receipts.get(action) ?? `${toolOf(action)} · nothing was sent`;

export const ranEntry = (action: string, fields: JsonObject, key: string): Entry => ({
  kind: "ran",
  title: labelOf(action),
  detail: summary(action, fields) || null,
  meta: metaOf(action),
  run: { action, key },
});

export const sentEntry = (text: string, attached: Attached | null): Entry => ({
  kind: "sent",
  title: "Sent to the agent",
  detail: `“${text}”`,
  meta: attached ? `${attached.chosenBy === "person" ? "Your choice" : "Suggested"}: ${labelOf(attached.action)}` : "No action attached",
});

const UNDONE = new Map<Undo, string>([["undone", "Nobody approved this, and you undid it."], ["failed", "The undo may not have finished. Check before you try again."]]);

export function withUndo<E extends Entry>(entry: E, key: string, undo: Undo): E {
  if (entry.run?.key !== key) return entry;
  if (entry.kind === "alone") return { ...entry, undo, detail: UNDONE.get(undo) ?? entry.detail };
  return { ...entry, undo, meta: undo === "undone" ? `Undone · ${entry.meta}` : entry.meta };
}

const UNDO: Record<Exclude<Undo, "none">, string> = { ready: "Undo", undoing: "Undoing", undone: "Undone", failed: "Try undo again" };

export function UndoButton({ state, what, onUndo }: { state: Undo; what: string; onUndo: () => void }): ReactElement | null {
  if (state === "none") return null;
  const idle = state === "ready" || state === "failed";
  return <button type="button" className="btn" data-kind="outline" aria-disabled={!idle} onClick={idle ? onUndo : undefined}>{UNDO[state]}<span className="sr"> {what}</span></button>;
}

const ICONS = {
  ran: <path d="m4.75 10.5 3.25 3.25 7.25-7.5" />,
  sent: <path d="M10 15.5v-11M5.5 9 10 4.5 14.5 9" />,
  alone: <path d="M11 3.75 5.25 11H10l-1 5.25L14.75 9H10Z" />,
};

export function RecordLine({ entry, onUndo }: { entry: Entry; onUndo?: () => void }): ReactElement {
  const { kind, title, detail, meta, amount, undo = "none" } = entry;
  return (
    <li className="rec" data-kind={kind}>
      <span className="rec-ic" aria-hidden="true">
        <svg className="i" viewBox="0 0 20 20" focusable="false">{ICONS[kind]}</svg>
      </span>
      <span className="rec-t">
        <b>{title}</b>
        {detail ? <span className="rec-d" role={onUndo ? "status" : undefined}>{detail}</span> : null}
        <small>{meta}</small>
      </span>
      {amount ? <span className="rec-amount">{amount}</span> : null}
      {onUndo ? <UndoButton state={undo} what={title} onUndo={onUndo} /> : null}
    </li>
  );
}
