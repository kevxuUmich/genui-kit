import { useState, type ReactElement, type ReactNode } from "react";
import { Grid } from "./Grid";
import "./chart.css";

type Props = { title: string; unit: string; period: string; columns: string[]; rows: string[][]; children: ReactNode };

const LONG = 1_000_000;

export const said = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
export const short = (value: number) => (Math.abs(value) < LONG ? said(value) : value.toLocaleString(undefined, { notation: "compact", maximumFractionDigits: 2 }));

export function Chart({ title, unit, period, columns, rows, children }: Props): ReactElement {
  const [table, setTable] = useState(false);
  const swap = table ? "Show as chart" : "Show as table";
  return (
    <>
      <div className="vw-sub">
        <p>{period ? `${unit}, ${period}` : unit}</p>
        <button type="button" className="vw-swap" aria-label={`${swap}: ${title}`} onClick={() => { setTable(!table); }}>{swap}</button>
      </div>
      {table ? <Grid label={title} columns={columns} rows={rows} /> : children}
    </>
  );
}
