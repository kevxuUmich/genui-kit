import type { ReactElement } from "react";
import "./table.css";

type Props = { label: string; columns: string[]; rows: string[][] };

export function Grid({ label, columns, rows }: Props): ReactElement {
  return (
    <div className="vw-scroll" role="region" aria-label={label} tabIndex={0}>
      <table className="vw-table">
        <thead><tr>{columns.map((column, index) => column ? <th key={index} scope="col">{column}</th> : <td key={index} />)}</tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>{row.map((cell, at) => at === 0 ? <th key={at} scope="row">{cell}</th> : <td key={at}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
