import type { LinePart } from "@kevinxu-cmd/genui-kit";
import { useState, type PointerEvent, type ReactElement } from "react";
import { Chart, said } from "./Chart";
import { scaleOf } from "./scale";

const WIDTH = 100;
const HEIGHT = 100;

export function Line({ part }: { part: LinePart }): ReactElement {
  const { title, unit, period, x, series } = part;
  const last = x.length - 1;
  const [at, setAt] = useState(last);
  const { ticks, low, high } = scaleOf(series.flatMap(({ values }) => values));
  const across = (index: number) => (index / last) * WIDTH;
  const down = (value: number) => HEIGHT - ((value - low) / (high - low)) * HEIGHT;
  const reading = series.map(({ label, values }) => `${label} ${said(values[at] ?? 0)}`).join(", ");
  const point = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setAt(Math.min(last, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * last))));
  };
  return (
    <Chart title={title} unit={unit} period={period} columns={["", ...series.map(({ label }) => label)]} rows={x.map((label, index) => [label, ...series.map(({ values }) => said(values[index] ?? 0))])}>
      <div className="vw-line">
        <div className="vw-ticks" aria-hidden="true">{ticks.map((tick) => <span key={tick} style={{ top: `${String(down(tick))}%` }}>{said(tick)}</span>)}</div>
        <div className="vw-plot" onPointerMove={point} onPointerDown={point} onPointerLeave={(event) => { if (event.pointerType === "mouse") setAt(last); }}>
          <svg viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`} preserveAspectRatio="none" aria-hidden="true">
            {ticks.map((tick) => <line key={tick} className="vw-rule" x1={0} x2={WIDTH} y1={down(tick)} y2={down(tick)} />)}
            <line className="vw-cross" x1={across(at)} x2={across(at)} y1={0} y2={HEIGHT} />
            {series.map(({ values }, index) => <polyline key={index} data-series={index} points={values.map((value, i) => `${String(across(i))},${String(down(value))}`).join(" ")} />)}
          </svg>
          {series.map(({ values }, index) => <i key={index} className="vw-dot" data-series={index} aria-hidden="true" style={{ left: `${String(across(at))}%`, top: `${String(down(values[at] ?? 0))}%` }} />)}
          <input type="range" className="vw-read" min={0} max={last} value={at} aria-label={`Read ${title}`} aria-valuetext={`${x[at] ?? ""}: ${reading}`} onChange={(event) => { setAt(Number(event.target.value)); }} />
        </div>
        <div className="vw-ends" aria-hidden="true"><span>{x[0]}</span><span>{x[last]}</span></div>
      </div>
      <p className="vw-key" aria-hidden="true">
        <b>{x[at]}</b>
        {series.map(({ label, values }, index) => <span key={index}><i data-series={index} />{label} <b>{said(values[at] ?? 0)}</b></span>)}
      </p>
    </Chart>
  );
}
