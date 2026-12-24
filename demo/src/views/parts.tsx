import type { Part, PartKind, StatsPart, StepsPart, TablePart, TextPart, TimelinePart } from "@kevinxu-cmd/genui-kit";
import type { ComponentType, ReactElement } from "react";
import { Bars } from "./Bars";
import { Grid } from "./Grid";
import { Line } from "./Line";
import { Matrix } from "./Matrix";
import { Shares } from "./Shares";

function Text({ part }: { part: TextPart }): ReactElement {
  return <p className="vw-text">{part.body}</p>;
}

function Stats({ part }: { part: StatsPart }): ReactElement {
  return (
    <>
      <dl className="vw-stats">
        {part.items.map(({ label, value, detail }, index) => (
          <div key={index}><dt>{label}</dt><dd><b>{value}</b> {detail}</dd></div>
        ))}
      </dl>
      {part.period ? <p className="vw-sub">{part.period}</p> : null}
    </>
  );
}

function Table({ part }: { part: TablePart }): ReactElement {
  return <Grid label={part.title} columns={part.columns} rows={part.rows} />;
}

function Timeline({ part }: { part: TimelinePart }): ReactElement {
  return (
    <ol className="vw-events">
      {part.events.map(({ when, what, detail }, index) => (
        <li key={index}><span>{when}</span><div><b>{what}</b>{detail ? <p>{detail}</p> : null}</div></li>
      ))}
    </ol>
  );
}

function Steps({ part }: { part: StepsPart }): ReactElement {
  return (
    <ol className="vw-steps">
      {part.items.map(({ label, detail }, index) => <li key={index}><b>{label}</b>{detail ? <p>{detail}</p> : null}</li>)}
    </ol>
  );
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
};

export function Drawing({ part }: { part: Part }): ReactElement {
  const Shape = drawings[part.kind] as ComponentType<{ part: Part }>;
  return <Shape part={part} />;
}
