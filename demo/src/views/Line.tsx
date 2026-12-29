import type { LinePart } from "@kevinxu-cmd/genui-kit";
import { useState, type CSSProperties, type PointerEvent, type ReactElement } from "react";
import { Chart, said, short } from "./Chart";
import { labelsFor, scaleOf } from "./scale";
import "./line.css";

const FULL = 100;
const LOWEST_ROOM = 80;
const LETTER = 7;
const APART = 24;
const PLOTS = [["wide", 460], ["narrow", 200]] as const;

const percent = (value: number) => `${String(value)}%`;

function isDip(values: number[], at: number): boolean {
  const beside = [values[at - 1], values[at + 1]].filter((value) => value !== undefined);
  return beside.reduce((sum, value) => sum + value, 0) / beside.length > (values[at] ?? 0);
}

function Labels({ x }: { x: string[] }): ReactElement {
  const longest = Math.max(...x.map((label) => label.length));
  return (
    <div className="ln-x" aria-hidden="true">
      {PLOTS.map(([size, width]) => (
        <div key={size} data-size={size}>
          {labelsFor(x.length, Math.floor(width / (longest * LETTER + APART))).map((at) => <span key={at} style={{ "--at": at / (x.length - 1) } as CSSProperties}>{x[at]}</span>)}
        </div>
      ))}
    </div>
  );
}

export function Line({ part }: { part: LinePart }): ReactElement {
  const { title, unit, period, x, series } = part;
  const last = x.length - 1;
  const [at, setAt] = useState(last);
  const [only, setOnly] = useState<number | null>(null);
  const { ticks, low, high } = scaleOf(series.flatMap(({ values }) => values));
  const across = (index: number) => (index / last) * FULL;
  const down = (value: number) => FULL - ((value - low) / (high - low)) * FULL;
  const reading = series.map(({ label, values }) => `${label} ${said(values[at] ?? 0)}`).join(", ");
  const point = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setAt(Math.min(last, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * last))));
  };
  const [first] = series;
  const alone = series.length === 1 && first ? first.values : null;
  const path = (values: number[]) => values.map((value, index) => `${String(across(index))},${String(down(value))}`).join(" ");
  const room = { "--ticks": Math.max(...ticks.map((tick) => short(tick).length)), "--value": alone ? short(alone[0] ?? 0).length : 0, "--first": x[0]?.length ?? 0, "--last": Math.max(x[last]?.length ?? 0, short(alone?.[last] ?? 0).length) } as CSSProperties;
  const faded = (index: number) => (only === null || only === index ? undefined : "");
  return (
    <Chart title={title} unit={unit} period={period} columns={["", ...series.map(({ label }) => label)]} rows={x.map((label, index) => [label, ...series.map(({ values }) => said(values[index] ?? 0))])}>
      <div className="ln" style={room}>
        <div className="ln-plot">
          {ticks.map((tick) => <div key={tick} className="ln-rule" data-base={tick === 0 ? "" : undefined} aria-hidden="true" style={{ top: percent(down(tick)) }}><span>{short(tick)}</span></div>)}
          <div className="ln-area" onPointerMove={point} onPointerDown={point} onPointerLeave={(event) => { if (event.pointerType === "mouse") setAt(last); }}>
            <svg viewBox={`0 0 ${String(FULL)} ${String(FULL)}`} preserveAspectRatio="none" aria-hidden="true">
              {alone ? <polygon points={`0,${String(down(0))} ${path(alone)} ${String(FULL)},${String(down(0))}`} /> : null}
              <line x1={across(at)} x2={across(at)} y1={0} y2={FULL} />
              {series.map(({ values }, index) => <polyline key={index} data-series={index} data-faded={faded(index)} points={path(values)} />)}
            </svg>
            <input type="range" className="ln-read" min={0} max={last} value={at} aria-label={`Read ${title}`} aria-valuetext={`${x[at] ?? ""}: ${reading}`} onChange={(event) => { setAt(Number(event.target.value)); }} />
          </div>
          {series.map(({ values }, index) => <i key={index} className="ln-dot" data-series={index} data-faded={faded(index)} aria-hidden="true" style={{ "--at": at / last, top: percent(down(values[at] ?? 0)) } as CSSProperties} />)}
          {alone ? (at === last ? [0, last] : [at]).map((index) => (
            <span key={index} className="ln-value" aria-hidden="true" data-below={isDip(alone, index) && down(alone[index] ?? 0) < LOWEST_ROOM ? "" : undefined} style={{ "--at": index / last, top: percent(down(alone[index] ?? 0)) } as CSSProperties}>
              {at === last ? null : <small>{x[index]} </small>}{short(alone[index] ?? 0)}
            </span>
          )) : null}
        </div>
        <Labels x={x} />
      </div>
      {alone ? null : (
        <div className="ln-key" role="group" aria-label={`Lines in ${title}`}>
          <b>{x[at]}</b>
          {series.map(({ label, values }, index) => (
            <button key={index} type="button" aria-pressed={only === index} onClick={() => { setOnly(only === index ? null : index); }}><i data-series={index} />{label} <b>{short(values[at] ?? 0)}</b></button>
          ))}
        </div>
      )}
    </Chart>
  );
}
