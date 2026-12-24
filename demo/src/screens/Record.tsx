import type { Attached } from "@kevinxu-cmd/genui-kit/react";
import type { JsonObject } from "@kevinxu-cmd/genui-kit";
import type { ReactElement } from "react";
import { labelOf, summary, toolOf } from "./fields";

export type Entry = { kind: "ran" | "sent"; title: string; detail: string | null; meta: string };

export const receipts = new Map([["calculate", "Calculation saved"], ["send_money", "Venmo · simulated payment"], ["trade_stocks", "Robinhood · simulated order"], ["buy_product", "Amazon · simulated order"]]);

export const ranEntry = (action: string, fields: JsonObject): Entry => ({
  kind: "ran",
  title: labelOf(action),
  detail: summary(action, fields) || null,
  meta: receipts.get(action) ?? `${toolOf(action)} · nothing was sent`,
});

export const sentEntry = (text: string, attached: Attached | null): Entry => ({
  kind: "sent",
  title: "Sent to the agent",
  detail: `“${text}”`,
  meta: attached ? `${attached.chosenBy === "person" ? "Your choice" : "Suggested"}: ${labelOf(attached.action)}` : "No action attached",
});

const ICONS = {
  ran: <path d="m4.75 10.5 3.25 3.25 7.25-7.5" />,
  sent: <path d="M10 15.5v-11M5.5 9 10 4.5 14.5 9" />,
};

export function RecordLine({ entry }: { entry: Entry }): ReactElement {
  return (
    <li className="rec" data-kind={entry.kind}>
      <span className="rec-ic" aria-hidden="true">
        <svg className="i" viewBox="0 0 20 20" focusable="false">{ICONS[entry.kind]}</svg>
      </span>
      <span className="rec-t">
        <b>{entry.title}</b>
        {entry.detail ? <span className="rec-d">{entry.detail}</span> : null}
        <small>{entry.meta}</small>
      </span>
    </li>
  );
}
