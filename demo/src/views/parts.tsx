import type { Part, PartKind, StatsPart, TablePart, TextPart } from "@kevinxu-cmd/genui-kit";
import type { ComponentType, ReactElement } from "react";
import { Bars } from "./Bars";
import { Flow } from "./Flow";
import { Grid } from "./Grid";
import { Line } from "./Line";
import { Matrix } from "./Matrix";
import { Shares } from "./Shares";
import { Amounts, Steps } from "./Steps";
import { Timeline } from "./Timeline";

const FIGURE = /^([^\p{L}\s\d]?\d[\d.,]*\s?%?)(.*)$/u;

function Text({ part }: { part: TextPart }): ReactElement {
  return <p className="vw-text">{part.body}</p>;
}

function Figure({ value }: { value: string }): ReactElement {
  const [, figure = value, unit = ""] = FIGURE.exec(value) ?? [];
  return <b><span>{figure}</span>{unit}</b>;
}

function Stats({ part }: { part: StatsPart }): ReactElement {
  const period = part.period ? <p className="vw-sub">{part.period}</p> : null;
  const isOne = part.items.length === 1;
  return (
    <>
      {isOne ? null : period}
      <dl className="vw-stats">
        {part.items.map(({ label, value, detail }, index) => (
          <div key={index}><dt>{label}</dt><dd><Figure value={value} /> {detail}</dd></div>
        ))}
      </dl>
      {isOne ? period : null}
    </>
  );
}

function Table({ part }: { part: TablePart }): ReactElement {
  return <Grid label={part.title} columns={part.columns} rows={part.rows} />;
}

const drawings: { [K in PartKind]: ComponentType<{ part: Extract<Part, { kind: K }> }> } = {
  text: Text,
  stats: Stats,
  bars: Bars,
  shares: Shares,
  line: Line,
  table: Table,
  compare: Matrix,
  timeline: Timeline,
  steps: Steps,
  amounts: Amounts,
  flow: Flow,
};

export function Drawing({ part }: { part: Part }): ReactElement {
  const Shape = drawings[part.kind] as ComponentType<{ part: Part }>;
  return <Shape part={part} />;
}
