import type { TimelinePart } from "@kevinxu-cmd/genui-kit";
import type { ReactElement } from "react";
import { gapOf } from "./time";
import "./timeline.css";

const ACROSS = 5;

export function Timeline({ part: { events } }: { part: TimelinePart }): ReactElement {
  return (
    <ol className="tl" data-across={events.length <= ACROSS ? "" : undefined}>
      {events.map(({ when, what, detail }, index) => {
        const gap = gapOf(when, events[index + 1]?.when ?? "");
        return (
          <li key={index}>
            <span className="tl-when">{when}</span>
            <div><b>{what}</b>{detail ? <p>{detail}</p> : null}</div>
            {gap ? <span className="tl-gap" aria-hidden="true">{gap}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}
