import type { BarsPart } from "@kevinxu-cmd/genui-kit";
import type { CSSProperties, ReactElement } from "react";
import { Chart, said } from "./Chart";

type Row = BarsPart["rows"][number];

const amountOf = ({ low, high }: Row) => (low === high ? said(low) : `${said(low)} to ${said(high)}`);
const sideOf = ({ low, high }: Row) => (low >= 0 ? undefined : high > 0 ? "both" : "below");
const percent = (value: number) => `${String(Math.round(value * 1000) / 10)}%`;

export function Bars({ part }: { part: BarsPart }): ReactElement {
  const { title, unit, period, rows, highlight } = part;
  const from = Math.min(0, ...rows.map(({ low }) => low));
  const span = Math.max(0, ...rows.map(({ high }) => high)) - from || 1;
  const across = (start: number, end: number): CSSProperties => ({ left: percent((start - from) / span), width: percent((end - start) / span) });
  return (
    <Chart title={title} unit={unit} period={period} columns={["", unit]} rows={rows.map((row) => [row.label, amountOf(row)])}>
      <ul className="vw-bars" data-signed={from < 0 ? "" : undefined} data-lit={highlight ? "" : undefined} style={{ "--zero": percent(-from / span) } as CSSProperties}>
        {rows.map((row, index) => (
          <li key={index} data-lit={highlight === row.label ? "" : undefined}>
            <span className="vw-name">{row.label}</span>
            <span className="vw-track" data-side={sideOf(row)} aria-hidden="true">
              <i data-reach="" style={across(Math.min(0, row.low), Math.max(0, row.high))} />
              {row.low > 0 ? <i style={across(0, row.low)} /> : null}
              {row.high < 0 ? <i style={across(row.high, 0)} /> : null}
            </span>
            <span className="vw-amount">{amountOf(row)}</span>
          </li>
        ))}
      </ul>
    </Chart>
  );
}
