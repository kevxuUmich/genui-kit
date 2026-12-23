import { useState, type ReactElement, type ReactNode } from "react";
import { Grid } from "./Grid";

type Props = { title: string; unit: string; period: string; columns: string[]; rows: string[][]; children: ReactNode };

export const said = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });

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
