import type { JsonObject } from "@kevinxu-cmd/genui-kit";
import type { Attached, CardView } from "@kevinxu-cmd/genui-kit/react";
import type { ReactElement } from "react";
import { ActionIcon } from "./ActionIcon";
import { labelOf, summary } from "./fields";
import { SymbolIcon } from "./Symbol";

export type Undo = CardView["undo"];
export type Entry = { kind: "ran" | "sent" | "alone"; action: string | null; title: string; detail: string | null; meta?: string | null; amount?: string | null; run?: { action: string; key: string }; undo?: Undo };

export const receipts = new Map([["calculate", "Calculation saved"], ["send_money", "Venmo · simulated payment"], ["trade_stocks", "Robinhood · simulated order"], ["buy_product", "Amazon · simulated order"], ["review_pull_request", "GitHub · simulated review"]]);

export const ranEntry = (action: string, fields: JsonObject, key: string): Entry => ({
  kind: "ran",
  action,
  title: labelOf(action),
  detail: summary(action, fields) || null,
  meta: receipts.get(action) ?? null,
  run: { action, key },
});

export const sentEntry = (text: string, attached: Attached | null): Entry => ({
  kind: "sent",
  action: attached?.action ?? null,
  title: `“${text}”`,
  detail: "Sent to the agent.",
  meta: attached && `${attached.chosenBy === "person" ? "Your choice" : "Suggested"}: ${labelOf(attached.action)}`,
});

const UNDONE = new Map([["create_event", "Removed from your calendar."]]);

function undoText(action: string, undo: Undo): string | undefined {
  if (undo === "failed") return "The undo may not have finished. Check before you try again.";
  return undo === "undone" ? UNDONE.get(action) : undefined;
}

export function withUndo<E extends Entry>(entry: E, key: string, undo: Undo): E {
  if (entry.run?.key !== key) return entry;
  if (entry.kind === "alone") return { ...entry, undo, detail: undoText(entry.run.action, undo) ?? entry.detail };
  return { ...entry, undo, ...(undo === "undone" && { meta: "Undone" }) };
}

const UNDO: Record<Exclude<Undo, "none">, string> = { ready: "Undo", undoing: "Undoing", undone: "Undone", failed: "Try undo again" };

export function UndoButton({ state, what, onUndo }: { state: Undo; what: string; onUndo: () => void }): ReactElement | null {
  if (state === "none") return null;
  const idle = state === "ready" || state === "failed";
  return <button type="button" className="btn" data-kind="outline" aria-disabled={!idle} onClick={idle ? onUndo : undefined}>{UNDO[state]}<span className="sr"> {what}</span></button>;
}

export function RecordLine({ entry, onUndo }: { entry: Entry; onUndo?: () => void }): ReactElement {
  const { action, title, detail, meta, amount, undo = "none" } = entry;
  return (
    <li className="rec" data-undo={undo}>
      <span className="frame-icon" data-tool={action ?? undefined} aria-hidden="true">{action ? <ActionIcon action={action} /> : <SymbolIcon name="chat" />}</span>
      <span className="rec-t">
        <b>{title}</b>
        {detail ? <span className="rec-d" role={onUndo ? "status" : undefined}>{detail}</span> : null}
        {meta ? <small>{meta}</small> : null}
      </span>
      {amount ? <span className="rec-amount">{amount}</span> : null}
      {onUndo ? <UndoButton state={undo} what={title} onUndo={onUndo} /> : null}
    </li>
  );
}
