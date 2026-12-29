import type { AmountsPart, StepsPart } from "@kevinxu-cmd/genui-kit";
import type { ReactElement } from "react";
import { minutesOf, totalOf } from "./time";
import "./steps.css";

const SHORT = 6;

type Step = StepsPart["items"][number];

function minutesOfAll(items: Step[]): number[] | null {
  const minutes = items.flatMap(({ time }) => minutesOf(time) ?? []);
  return minutes.length === items.length && minutes.some((one) => one > 0) ? minutes : null;
}

const longestOf = (minutes: number[] | null) => (minutes ? minutes.indexOf(Math.max(...minutes)) : -1);

export function Amounts({ part }: { part: AmountsPart }): ReactElement {
  return (
    <ul className="am">
      {part.items.map(({ label, amount, detail }, index) => (
        <li key={index}><b>{amount}</b><div>{label}{detail ? <p>{detail}</p> : null}</div></li>
      ))}
    </ul>
  );
}

export function Steps({ part }: { part: StepsPart }): ReactElement {
  const longest = longestOf(minutesOfAll(part.items));
  return (
    <ol className="st">
      {part.items.map(({ label, time, detail }, index) => (
        <li key={index} data-longest={index === longest ? "" : undefined}>
          <i aria-hidden="true">{index + 1}</i>
          <div><b>{label}</b>{detail ? <p>{detail}</p> : null}</div>
          {time ? <span className="st-time">{time}</span> : null}
        </li>
      ))}
    </ol>
  );
}

export function TimeStrip({ part }: { part: StepsPart }): ReactElement | null {
  const minutes = minutesOfAll(part.items);
  if (!minutes) return null;
  const longest = longestOf(minutes);
  return (
    <section className="vw-row" aria-label="Time in all">
      <h4>{totalOf(minutes.reduce((sum, one) => sum + one, 0))} in all</h4>
      <div className="ts" aria-hidden="true">
        {part.items.map(({ label, time }, index) => (
          <div key={index} data-longest={index === longest ? "" : undefined} style={{ flexGrow: minutes[index] ?? 0 }}>
            <div className="ts-block" data-long={time.length > SHORT ? "" : undefined}><span>{label.split(" ")[0]}</span><b>{time}</b></div>
          </div>
        ))}
      </div>
    </section>
  );
}
