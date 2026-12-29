import { flowRows, type FlowArrow, type FlowBox, type FlowPart } from "@kevinxu-cmd/genui-kit";
import type { CSSProperties, ReactElement } from "react";
import "./flow.css";

function spoken({ to, answer, how }: FlowBox["goes"][number], from: string): string {
  const back = to === from ? "repeats" : `back to ${to}`;
  if (answer) return `${answer}: ${how === "back" ? back : to}`;
  return how === "back" ? back.replace(/^./u, (first) => first.toUpperCase()) : `Next: ${to}`;
}

function Box({ box }: { box: FlowBox }): ReactElement {
  return (
    <div role="listitem" className="fl-box" data-asks={box.asks ? "" : undefined} data-ends={box.ends ? "" : undefined} style={{ "--at": box.at } as CSSProperties}>
      <b>{box.label}</b>
      {box.detail ? <p>{box.detail}</p> : null}
      {box.goes.map((link, index) => <p key={index} className={link.how === "arrow" ? "fl-goes sr" : "fl-goes"}>{spoken(link, box.label)}</p>)}
    </div>
  );
}

function Arrows({ arrows }: { arrows: FlowArrow[] }): ReactElement {
  const meets = ({ to }: FlowArrow) => arrows.filter((other) => other.to === to).length > 1;
  return (
    <div className="fl-gap" aria-hidden="true">
      {arrows.map((arrow, index) => (
        <div key={index} className="fl-arrow" data-meets={meets(arrow) ? "" : undefined} style={{ "--from": arrow.from, "--to": arrow.to } as CSSProperties}>
          <i /><i /><i />
          {arrow.answer ? <span><b>{arrow.answer}</b></span> : null}
        </div>
      ))}
    </div>
  );
}

export function Flow({ part }: { part: FlowPart }): ReactElement {
  const rows = flowRows(part.links) ?? [];
  const across = Math.max(1, ...rows.map(({ boxes }) => boxes.length));
  return (
    <div role="list" className="fl" data-across={across} style={{ "--across": across } as CSSProperties}>
      {rows.map(({ boxes, arrows }, index) => (
        <div key={index} className="fl-step">
          <div className="fl-row">{boxes.map((box) => <Box key={box.label} box={box} />)}</div>
          {arrows.length > 0 ? <Arrows arrows={arrows} /> : null}
        </div>
      ))}
    </div>
  );
}
