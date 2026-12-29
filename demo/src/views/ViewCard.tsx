import { arrange, type Part, type StepsPart } from "@kevinxu-cmd/genui-kit";
import type { Generated } from "@kevinxu-cmd/genui-kit/react";
import { Fragment, useId, type ReactElement } from "react";
import { Drawing } from "./parts";
import { TimeStrip } from "./Steps";
import "../screens/card-frame.css";
import "./views.css";

type Props = { view: Generated; asked?: boolean; onRetry: () => void; onContinue?: () => void };

const FAILED = new Map([
  ["unsupported", "Sent to the agent. Building a view needs the live version of this demo, but the infectious diseases example works here."],
  ["cap", "Hey, it's Kevin. This demo runs on my own API key, and it has reached the limit I set for today. Try again tomorrow, or pick one of the quick actions, which still work."],
  ["limit", "That was a lot of requests at once. Wait a minute, then try again."],
]);
const FINAL = new Set(["unsupported", "cap"]);

function statusOf({ status, parts, error }: Generated): string {
  if (status === "building") return parts.length > 0 ? "Drawing the next part" : "Building a view";
  if (status === "none") return "Sent to the agent. There was nothing to draw.";
  return FAILED.get(error ?? "") ?? (parts.length > 0 ? "The view stopped before it was finished." : "The view could not be built.");
}

function timedSteps([first, second]: Part[]): StepsPart | null {
  return first?.kind === "amounts" && second?.kind === "steps" ? second : null;
}

const isOneStat = (part: Part) => part.kind === "stats" && part.items.length === 1;

export function ViewCard({ view, asked = false, onRetry, onContinue }: Props): ReactElement {
  const titleId = useId();
  const { text, title, lead, parts, status, error } = view;
  const lines = arrange(view, status === "building");
  const heading = asked ? text : title;
  const retry = status === "cut" && !FINAL.has(error ?? "");
  const goOn = parts.length > 0 || status === "building" ? onContinue : undefined;
  return (
    <article className="frame vw" data-status={status} {...(heading ? { "aria-labelledby": titleId } : { "aria-label": text })} aria-busy={status === "building"}>
      <header className="vw-head">
        {heading ? <h3 id={titleId} className={asked ? undefined : "sr"}>{heading}</h3> : null}
        <div className="vw-say">
          <p role="status" className={status === "done" ? "vw-lead" : "vw-status"}>{status === "done" ? lead || title : statusOf(view)}</p>
          {lines.length > 0 ? <p className="vw-from">From the model, not looked up</p> : null}
        </div>
      </header>
      {lines.map((line, index) => {
        const timed = timedSteps(line);
        return (
          <Fragment key={index}>
            <div className="vw-row" data-across={line.length}>
              {line.map((part, at) => (
                <section key={at} className="vw-part" data-kind={part.kind} aria-label={part.title}>
                  <h4 className={isOneStat(part) ? "sr" : undefined}>{part.title}</h4>
                  <Drawing part={part} />
                </section>
              ))}
            </div>
            {timed ? <TimeStrip part={timed} /> : null}
          </Fragment>
        );
      })}
      {retry || goOn ? (
        <div className="frame-foot">
          {retry ? <button type="button" className="btn" data-kind="outline" onClick={onRetry}>Try again</button> : null}
          {goOn ? <button type="button" className="btn" data-kind="outline" onClick={goOn}>Continue in chat</button> : null}
        </div>
      ) : null}
    </article>
  );
}
