import type { SharesPart } from "@kevinxu-cmd/genui-kit";
import type { ReactElement } from "react";
import { Chart, said } from "./Chart";

const percent = (share: number) => `${said(share)}%`;

export function Shares({ part }: { part: SharesPart }): ReactElement {
  const { title, unit, period, rows } = part;
  const left = Math.round((100 - rows.reduce((sum, { share }) => sum + share, 0)) * 100) / 100;
  const slices = left > 0 ? [...rows, { label: "Other", share: left }] : rows;
  const seriesOf = (index: number) => (index < rows.length ? index : undefined);
  return (
    <Chart title={title} unit={unit} period={period} columns={["", unit]} rows={slices.map(({ label, share }) => [label, percent(share)])}>
      <div className="vw-whole" aria-hidden="true">{slices.map(({ share }, index) => <i key={index} data-series={seriesOf(index)} style={{ flexGrow: share }} />)}</div>
      <ul className="vw-slices">
        {slices.map(({ label, share }, index) => (
          <li key={index}><i data-series={seriesOf(index)} aria-hidden="true" /><span>{label}</span><span className="vw-amount">{percent(share)}</span></li>
        ))}
      </ul>
    </Chart>
  );
}
